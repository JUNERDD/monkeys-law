#import "MacUpdatePrepare.h"
#import <Security/Security.h>
#include <sys/mount.h>
#include <sys/stat.h>
#include <unistd.h>

static NSString *const gameID = @"cc.monkeyslaw.client";

static void fail(NSError **error, NSInteger code, NSString *reason) {
    *error = [NSError errorWithDomain:@"cc.monkeyslaw.update" code:code
                             userInfo:@{NSLocalizedDescriptionKey: reason}];
}

static BOOL run(NSString *tool, NSArray<NSString *> *args) {
    NSTask *task = [NSTask new];
    task.executableURL = [NSURL fileURLWithPath:tool];
    task.arguments = args;
    NSFileHandle *nullDevice = NSFileHandle.fileHandleWithNullDevice;
    task.standardInput = nullDevice;
    task.standardOutput = nullDevice;
    task.standardError = nullDevice;
    if (![task launchAndReturnError:nil]) return NO;
    [task waitUntilExit];
    return task.terminationReason == NSTaskTerminationReasonExit && task.terminationStatus == 0;
}

static NSDictionary *bundleInfo(NSURL *url) {
    struct stat st;
    if (lstat(url.fileSystemRepresentation, &st) != 0 || !S_ISDIR(st.st_mode)) return nil;
    NSURL *plist = [url URLByAppendingPathComponent:@"Contents/Info.plist"];
    NSData *data = [NSData dataWithContentsOfURL:plist];
    if (!data) return nil;
    id info = [NSPropertyListSerialization propertyListWithData:data options:0 format:nil error:nil];
    if (![info isKindOfClass:NSDictionary.class] || ![info[@"CFBundleIdentifier"] isEqual:gameID] ||
        ![info[@"CFBundlePackageType"] isEqual:@"APPL"]) return nil;
    return info;
}

static BOOL isUpgrade(NSString *old, NSString *version) {
    if (![old isKindOfClass:NSString.class] || old.length == 0) return NO;
    NSArray<NSString *> *parts = [old componentsSeparatedByCharactersInSet:
                                      [NSCharacterSet characterSetWithCharactersInString:@"-+"]];
    NSString *base = parts.firstObject;
    NSComparisonResult order = [version compare:base options:NSNumericSearch];
    return order == NSOrderedDescending ||
           (order == NSOrderedSame && [old hasPrefix:[base stringByAppendingString:@"-"]]);
}

static BOOL validSignedReplacement(NSURL *installed, NSURL *replacement) {
    SecStaticCodeRef oldCode = NULL, newCode = NULL;
    SecRequirementRef requirement = NULL;
    CFDictionaryRef signingInfo = NULL;
    SecCSFlags deep = kSecCSStrictValidate | kSecCSCheckAllArchitectures | kSecCSCheckNestedCode;
    BOOL valid = SecStaticCodeCreateWithPath((__bridge CFURLRef)installed, 0, &oldCode) == 0 &&
                 SecStaticCodeCreateWithPath((__bridge CFURLRef)replacement, 0, &newCode) == 0 &&
                 SecStaticCodeCheckValidity(oldCode, deep, NULL) == 0 &&
                 SecCodeCopySigningInformation(oldCode, kSecCSSigningInformation, &signingInfo) == 0;
    if (valid) {
        NSNumber *flags = ((__bridge NSDictionary *)signingInfo)[(__bridge id)kSecCodeInfoFlags];
        valid = [flags isKindOfClass:NSNumber.class];
        // A certificate-signed installation pins its publisher using Apple's designated requirement.
        // Ad-hoc builds have no publisher identity and rely on the authenticated release archive.
        if (valid && !(flags.unsignedIntValue & kSecCodeSignatureAdhoc))
            valid = SecCodeCopyDesignatedRequirement(oldCode, 0, &requirement) == 0;
        if (valid) valid = SecStaticCodeCheckValidity(newCode, deep, requirement) == 0;
    }
    if (requirement) CFRelease(requirement);
    if (signingInfo) CFRelease(signingInfo);
    if (newCode) CFRelease(newCode);
    if (oldCode) CFRelease(oldCode);
    return valid;
}

NSURL *MLPrepareUpdate(NSURL *archive, NSURL *installed, NSURL *work, NSString *version,
                       NSError **error) {
    NSFileManager *fm = NSFileManager.defaultManager;
    struct statfs fs;
    NSNumber *swapSupported = nil;
    [installed getResourceValue:&swapSupported forKey:NSURLVolumeSupportsSwapRenamingKey error:nil];
    if (statfs(installed.fileSystemRepresentation, &fs) != 0 || (fs.f_flags & MNT_RDONLY) ||
        [installed.pathComponents containsObject:@"AppTranslocation"] ||
        (swapSupported && !swapSupported.boolValue) ||
        ![fm isDeletableFileAtPath:installed.path]) {
        fail(error, MLBadLocation, @"The installed app cannot be replaced at this location.");
        return nil;
    }
    if (!isUpgrade(bundleInfo(installed)[@"CFBundleShortVersionString"], version)) {
        fail(error, MLBadUpdate, @"The installed game does not match the requested upgrade.");
        return nil;
    }

    NSURL *parent = installed.URLByDeletingLastPathComponent;
    NSURL *stage = [parent URLByAppendingPathComponent:
                        [@".monkeys-law-update-" stringByAppendingString:NSUUID.UUID.UUIDString]];
    if (mkdir(stage.fileSystemRepresentation, 0700) != 0) {
        fail(error, MLBadLocation, @"The installed app's folder is not writable.");
        return nil;
    }
    NSURL *mount = [work URLByAppendingPathComponent:@"image"];
    NSURL *next = [stage URLByAppendingPathComponent:@"Game.app"];
    NSURL *source = [mount URLByAppendingPathComponent:@"Monkey's Law.app"];
    BOOL attached = mkdir(mount.fileSystemRepresentation, 0700) == 0 &&
                    run(@"/usr/bin/hdiutil", @[@"attach", @"-readonly", @"-nobrowse", @"-noautoopen",
                                                @"-mountpoint", mount.path, archive.path]);
    BOOL valid = attached && [bundleInfo(source)[@"CFBundleShortVersionString"] isEqual:version] &&
                 run(@"/usr/bin/ditto", @[@"--rsrc", @"--extattr", @"--acl", @"--qtn",
                                          source.path, next.path]) &&
                 [bundleInfo(next)[@"CFBundleShortVersionString"] isEqual:version] &&
                 validSignedReplacement(installed, next);
    BOOL detached = !attached || run(@"/usr/bin/hdiutil", @[@"detach", mount.path]);
    rmdir(mount.fileSystemRepresentation);
    if (!valid || !detached) {
        [fm removeItemAtURL:stage error:nil];
        fail(error, MLBadUpdate, @"The game disk image could not be prepared or verified.");
        return nil;
    }
    return stage;
}
