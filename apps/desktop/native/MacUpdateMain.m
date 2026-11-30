#import "MacUpdatePrepare.h"
#import <AppKit/AppKit.h>
#include <libproc.h>
#include <signal.h>
#include <stdio.h>
#include <sys/event.h>
#include <sys/stat.h>
#include <unistd.h>

static volatile sig_atomic_t cancelled;
static void cancelInstall(int signalNumber) { (void)signalNumber; cancelled = 1; }

static void report(const char *kind, NSString *reason) {
    printf("%s %s\n", kind, reason.UTF8String ?: "");
    fflush(stdout);
}

static BOOL launch(NSURL *bundle, NSString *profile) {
    NSWorkspaceOpenConfiguration *configuration = NSWorkspaceOpenConfiguration.configuration;
    configuration.createsNewApplicationInstance = YES;
    // Return ordinary launch failures to the rollback path. Gatekeeper still presents any required UI.
    configuration.promptsUserIfNeeded = NO;
    if (profile) configuration.arguments = @[profile];
    dispatch_semaphore_t finished = dispatch_semaphore_create(0);
    __block BOOL opened = NO;
    [NSWorkspace.sharedWorkspace openApplicationAtURL:bundle configuration:configuration
                                    completionHandler:^(NSRunningApplication *app, NSError *error) {
        opened = (app != nil && error == nil);
        dispatch_semaphore_signal(finished);
    }];
    dispatch_semaphore_wait(finished, DISPATCH_TIME_FOREVER);
    return opened;
}

static BOOL waitForExit(int queue) {
    struct kevent event;
    struct timespec timeout = {.tv_sec = 60};
    return !cancelled && kevent(queue, NULL, 0, &event, 1, &timeout) == 1 &&
           event.filter == EVFILT_PROC && (event.fflags & NOTE_EXIT) && !(event.flags & EV_ERROR);
}

static BOOL sameItem(NSURL *url, struct stat recorded) {
    struct stat current;
    return lstat(url.fileSystemRepresentation, &current) == 0 &&
           current.st_dev == recorded.st_dev && current.st_ino == recorded.st_ino;
}

static int install(NSURL *archive, NSURL *executable, NSString *version, NSURL *work,
                   NSString *profile) {
    pid_t parent = getppid();
    char path[PROC_PIDPATHINFO_MAXSIZE] = {0};
    NSURL *bundle = executable.URLByDeletingLastPathComponent.URLByDeletingLastPathComponent
                             .URLByDeletingLastPathComponent;
    struct stat original;
    if (parent <= 1 || proc_pidpath(parent, path, sizeof(path)) <= 0 ||
        ![[NSURL fileURLWithFileSystemRepresentation:path isDirectory:NO relativeToURL:nil]
             .URLByResolvingSymlinksInPath.path isEqual:executable.path] ||
        ![[NSBundle bundleWithURL:bundle].executableURL.URLByResolvingSymlinksInPath.path
             isEqual:executable.path] || ![bundle.pathExtension isEqual:@"app"] ||
        lstat(bundle.fileSystemRepresentation, &original) != 0 || !S_ISDIR(original.st_mode)) {
        report("ERROR", @"The installed application could not be identified.");
        return 1;
    }
    // Register the live parent now, so exit and PID reuse cannot race the handoff.
    int queue = kqueue();
    struct kevent subscription;
    EV_SET(&subscription, (uintptr_t)parent, EVFILT_PROC, EV_ADD | EV_ONESHOT, NOTE_EXIT, 0, NULL);
    if (queue < 0 || kevent(queue, &subscription, 1, NULL, 0, NULL) != 0) {
        if (queue >= 0) close(queue);
        report("ERROR", @"The running application could not be monitored.");
        return 1;
    }
    NSError *error = nil;
    NSURL *stage = MLPrepareUpdate(archive, bundle, work, version, &error);
    if (!stage) {
        close(queue);
        report(error.code == MLBadLocation ? "LOCATION" : "ERROR", error.localizedDescription);
        return 1;
    }
    NSURL *next = [stage URLByAppendingPathComponent:@"Game.app"];
    struct stat stagingDirectory, candidate;
    if (lstat(stage.fileSystemRepresentation, &stagingDirectory) != 0 ||
        lstat(next.fileSystemRepresentation, &candidate) != 0) {
        close(queue);
        report("ERROR", @"The staged update is no longer available.");
        return 1;
    }
    report("READY", nil);
    char command[12];
    BOOL consented = fgets(command, sizeof(command), stdin) && strcmp(command, "INSTALL\n") == 0;
    BOOL exited = consented && waitForExit(queue);
    close(queue);
    int result = 1;
    BOOL keepBackup = NO;
    if (exited && sameItem(bundle, original)) {
        if (!sameItem(stage, stagingDirectory) || !sameItem(next, candidate) ||
            renamex_np(bundle.fileSystemRepresentation, next.fileSystemRepresentation, RENAME_SWAP) != 0) {
            launch(bundle, profile);
        } else if (launch(bundle, profile)) {
            result = 0;
        } else if (sameItem(bundle, candidate) && sameItem(next, original) &&
                   renamex_np(bundle.fileSystemRepresentation, next.fileSystemRepresentation,
                              RENAME_SWAP) == 0) {
            launch(bundle, profile);
        } else {
            // Our original app is still the recoverable copy in the staging directory.
            keepBackup = YES;
        }
    }
    if (!keepBackup && sameItem(stage, stagingDirectory))
        [NSFileManager.defaultManager removeItemAtURL:stage error:nil];
    return result;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 4 && argc != 5) return 1;
        signal(SIGPIPE, SIG_IGN);
        struct sigaction action = {.sa_handler = cancelInstall};
        sigemptyset(&action.sa_mask);
        sigaction(SIGTERM, &action, NULL);
        NSURL *helper = [NSURL fileURLWithFileSystemRepresentation:argv[0] isDirectory:NO
                                                   relativeToURL:nil].URLByResolvingSymlinksInPath;
        NSURL *work = helper.URLByDeletingLastPathComponent;
        struct stat privateDir;
        if (![helper.lastPathComponent isEqual:@"monkeys-law-updater"] ||
            ![work.lastPathComponent hasPrefix:@"monkeys-law-mac-install-"] ||
            lstat(work.fileSystemRepresentation, &privateDir) != 0 || !S_ISDIR(privateDir.st_mode) ||
            privateDir.st_uid != geteuid() || (privateDir.st_mode & 0777) != 0700) {
            report("ERROR", @"The installer requires a private working directory.");
            return 1;
        }
        NSArray<NSString *> *args = NSProcessInfo.processInfo.arguments;
        NSURL *archive = [NSURL fileURLWithPath:args[1]];
        NSURL *executable = [NSURL fileURLWithPath:args[3]].URLByResolvingSymlinksInPath;
        NSString *profile = argc == 5 ? args[4] : nil;
        if (profile && ![profile hasPrefix:@"--user-data-dir=/"]) return 1;
        int result = install(archive, executable, args[2], work, profile);
        unlink(helper.fileSystemRepresentation);
        rmdir(work.fileSystemRepresentation);
        return result;
    }
}
