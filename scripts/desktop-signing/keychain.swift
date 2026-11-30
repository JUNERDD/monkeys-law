import Darwin
import Foundation
import Security

private let maxValueBytes = 64 * 1024

private enum Slot: String {
    case signing, password

    var attributes: [CFString: Any] {
        let service = self == .signing
            ? "Monkey’s Law Desktop Release Signing"
            : "Monkey’s Law Desktop Update Backup Password"
        return [
            kSecClass: kSecClassGenericPassword,
            kSecAttrService: service,
            kSecAttrAccount: "JUNERDD/monkeys-law",
        ]
    }
}

private struct Failure: Error {
    let message: String

    init(_ message: String) {
        self.message = message
    }
}

private func requireOutputPipe() throws {
    var info = stat()
    if fstat(STDOUT_FILENO, &info) == 0 {
        switch info.st_mode & S_IFMT {
        case S_IFIFO:
            return
        case S_IFSOCK:
            // Node can connect child stdio with a Unix-domain socket pair.
            var address = sockaddr()
            var size = socklen_t(MemoryLayout.size(ofValue: address))
            if getsockname(STDOUT_FILENO, &address, &size) == 0 && address.sa_family == AF_UNIX {
                return
            }
        default:
            break
        }
    }
    throw Failure("Secret output requires a pipe.")
}

private func readItem(_ slot: Slot) throws -> Data? {
    var query = slot.attributes
    query[kSecReturnData] = true
    query[kSecMatchLimit] = kSecMatchLimitOne
    var result: CFTypeRef?
    let status = SecItemCopyMatching(query as CFDictionary, &result)
    if status == errSecItemNotFound { return nil }
    guard status == errSecSuccess else {
        throw Failure("Keychain read failed (OSStatus \(status)).")
    }
    guard let data = result as? Data else { throw Failure("Keychain returned invalid data.") }
    return data
}

private func readInput() throws -> Data {
    guard isatty(STDIN_FILENO) == 0 else {
        throw Failure("Secret input requires redirected stdin.")
    }
    var value = Data()
    while true {
        let remaining = maxValueBytes - value.count
        let chunk = try FileHandle.standardInput.read(upToCount: min(8192, remaining + 1))
        guard let chunk, !chunk.isEmpty else { break }
        guard chunk.count <= remaining else { throw Failure("Input is too long.") }
        value.append(chunk)
    }
    guard !value.isEmpty else { throw Failure("Secret input is empty.") }
    return value
}

private func putItem(_ slot: Slot, value: Data) throws {
    var attributes = slot.attributes
    attributes[kSecValueData] = value
    let status = SecItemAdd(attributes as CFDictionary, nil)
    if status == errSecDuplicateItem {
        guard let existing = try readItem(slot), existing == value else {
            throw Failure("An existing Keychain item could not be matched to the input.")
        }
    } else if status != errSecSuccess {
        throw Failure("Keychain add failed (OSStatus \(status)).")
    }
}

private func promptPassword() throws {
    // One extra byte lets us reject an overlong password even if readpassphrase truncates it.
    var buffer = [CChar](repeating: 0, count: maxValueBytes + 2)
    try buffer.withUnsafeMutableBufferPointer { storage in
        guard let pointer = storage.baseAddress else {
            throw Failure("Password buffer unavailable.")
        }
        defer { _ = memset_s(pointer, storage.count, 0, storage.count) }
        let input = readpassphrase(
            "Desktop update backup password: ", pointer, storage.count, RPP_REQUIRE_TTY | RPP_ECHO_OFF
        )
        guard input != nil else {
            throw Failure("Could not read a password from the controlling terminal.")
        }
        let length = strlen(pointer)
        guard length > 0, length <= maxValueBytes else { throw Failure("Invalid password length.") }
        let value = Data(bytesNoCopy: pointer, count: length, deallocator: .none)
        try FileHandle.standardOutput.write(contentsOf: value)
    }
}

private func run() throws {
    let arguments = CommandLine.arguments
    let usage = Failure("Usage: swift keychain.swift get|put signing|password, or prompt password")
    guard arguments.count == 3, let slot = Slot(rawValue: arguments[2]) else { throw usage }
    switch arguments[1] {
    case "get":
        try requireOutputPipe()
        guard let value = try readItem(slot) else { exit(44) }
        try FileHandle.standardOutput.write(contentsOf: value)
    case "put":
        let value = try readInput()
        try putItem(slot, value: value)
    case "prompt" where slot == .password:
        try requireOutputPipe()
        try promptPassword()
    default:
        throw usage
    }
}

signal(SIGPIPE, SIG_IGN)
do {
    try run()
} catch let failure as Failure {
    fputs("\(failure.message)\n", stderr)
    exit(1)
} catch {
    fputs("Could not transfer secret data.\n", stderr)
    exit(1)
}
