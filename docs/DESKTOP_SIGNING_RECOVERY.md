# 在新 Mac 上恢复桌面更新签名密钥

只有需要在本机给桌面更新签名的维护者才需要恢复私钥。日常开发装好 Node.js 24+ 和 pnpm 12+，从仓库根目录运行 `pnpm install --frozen-lockfile` 和 `pnpm dev` 即可。本地打包使用 `pnpm desktop:package`。现有 CI 发布按需读取 GitHub Actions 的 `DESKTOP_UPDATE_PRIVATE_KEY`，GitHub 页面无法取回已保存的值。Apple Developer ID 证书用于给 macOS 应用签名，另行管理。

## 在旧 Mac 上保管备份和口令

1. 从受信任的游戏仓库根目录运行以下命令。已有备份可直接运行第二条。创建备份时，`openssl version` 应显示 OpenSSL 3。如果系统自带的是 LibreSSL，可运行 `brew install openssl@3`，再在当前终端运行 `export PATH="$(brew --prefix openssl@3)/bin:$PATH"`。

   ```sh
   node scripts/desktop-signing-key.mjs backup
   node scripts/desktop-signing-key.mjs verify
   ```

2. 在 Finder 中确认密文已同步到 `iCloud Drive/Monkey's Law/Signing/desktop-update-61983fb3d293.pk8.pem`。备份使用 PKCS#8 PBES2、AES-256-CBC 和 PBKDF2-HMAC-SHA256（600,000 次迭代），口令由 32 个随机字节生成。[OpenSSL PKCS#8 格式说明](https://docs.openssl.org/3.6/man1/openssl-pkcs8/)
3. 抹掉或交还旧 Mac 前，打开“钥匙串访问”，在本机钥匙串（默认为“登录”）中找到服务 `Monkey’s Law Desktop Update Backup Password`、账户 `JUNERDD/monkeys-law`，选择“显示密码”。将这条**恢复口令**单独保存到新 Mac 可访问的密码管理器。登录钥匙串中的普通项目不保证经 iCloud 同步。恢复时在脚本的隐藏提示中输入口令，避免它进入命令行、Git 或密文所在的云盘目录。

## 在新 Mac 上验签和恢复

1. 安装 Node.js 24+ 和 Xcode Command Line Tools（`xcode-select --install`）。在 Finder 中从 iCloud Drive 下载上述密文，并准备好独立保存的恢复口令。验签和恢复只需 Node.js 和 Command Line Tools。
2. 在受信任的 `JUNERDD/monkeys-law` 仓库根目录打开本机终端，运行以下命令。`verify` 优先读取已保存的口令，需要时提示隐藏输入。它用解密后的私钥签署一次性随机挑战，再用游戏内置公钥验签。

   ```sh
   node scripts/desktop-signing-key.mjs verify
   ```

   成功时核对输出的公钥指纹。游戏 0.8.0 内置 Ed25519 公钥的 SHA-256（SPKI DER）为 `61983fb3d2936cbbe99733e90268330cf9c289a7eb46b64dafcdaee1db885875`。[仓库内的公钥](../apps/desktop/update-public-key.pem)

3. 需要在新 Mac 本地签名时，运行恢复命令。首次手输的口令只用于当次 `verify`，此时 `restore` 会再次提示输入。`restore` 先执行相同验签，再把私钥和恢复口令分别写入本机钥匙串，并从钥匙串读回私钥试签。已有匹配项时可重复运行。`verify` 和 `restore` 都可在命令末尾追加用双引号括住的密文文件路径。

   ```sh
   node scripts/desktop-signing-key.mjs restore
   ```

解密失败时，确认密文已下载完整，且取用的是上述服务保存的恢复口令。指纹不符时，先核对仓库来源和备份文件。若 `restore` 报钥匙串项目冲突，脚本会保留原值。在“钥匙串访问”中按账户 `JUNERDD/monkeys-law` 核对私钥服务 `Monkey’s Law Desktop Release Signing` 和口令服务 `Monkey’s Law Desktop Update Backup Password`。需要保留旧项时，可用单独的 macOS 用户恢复。
