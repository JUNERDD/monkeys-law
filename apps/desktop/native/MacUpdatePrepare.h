#import <Foundation/Foundation.h>

enum { MLBadUpdate = 1, MLBadLocation = 2 };

// Returns a private staging directory on the installed bundle's volume. Its Game.app
// is fully copied and validated and the disk image is detached before returning.
NSURL *MLPrepareUpdate(NSURL *archive, NSURL *installed, NSURL *work, NSString *version,
                       NSError **error);
