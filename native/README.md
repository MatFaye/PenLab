# Desktop and mobile builds

[Get PenLab](../README.md#get-penlab-54-beta) · [Package SHA-256](../downloads/SHA256SUMS)

The two hosts embed the same local app as the browser. Both ship its models and videos. On smaller devices, tracking processes a frame at a time at up to 576 pixels on the long edge and 30 samples per second. Both hosts include the same PP-OCRv6 weights, WASM runtime, English dictionary and secondary readers. Use an updated WebView with module workers, OffscreenCanvas, DecompressionStream and WebAssembly. If OCR fails, the app labels its fallback. See the [5.4 tests](../research/ASTRA.md).

## Windows x64

Extract the entire ZIP to a writable folder, then launch `PenLab.exe`. The executable targets Windows 10/11 x64 with .NET Framework 4.8 and [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/). This build has no Authenticode signature.

Build with Python 3, .NET SDK 8 and access to NuGet for the first restore. Run from the repository root.

```bash
python native/windows/build.py
```

The [WinForms host](windows/Program.cs) maps the unpacked app directory to a local virtual origin. It uses the WebView2 profile under the user’s local application data directory. No web server is started. WebView2 bindings, loader and third-party notices are bundled. The system runtime is separate.

## Android

The package name is `io.github.matfaye.penlab`. Version 5.4.0 beta uses code 50400, minimum API 26, target API 36 and a project signing certificate. Use a recent Android System WebView. Android may ask you to authorize installation from the download source. The [manifest](android/AndroidManifest.xml) declares no permissions. The [host](android/java/MainActivity.java) serves packaged assets and uses the system picker for opening and saving files.

The APK is signed with schemes v2 and v3. The signing certificate SHA-256 is `1a7c9d2374caad1d222c6cba014a8a0efc25a1bd6d36ea2e10e2b86c1e2b97d2`. Check the certificate with Android SDK Build Tools.

```bash
apksigner verify --verbose --print-certs downloads/PenLab-Android.apk
```

To build your own APK, use Linux, Python 3, JDK 21 and Android SDK Platform 36 with Build Tools 36.0.0. Set `ANDROID_HOME` to your SDK. Keep the signing key outside the repository. For an independent build, create your own key once. Use the same password for the key and the keystore.

```bash
export PENLAB_KEYSTORE="$HOME/penlab-local.p12"
keytool -genkeypair -keystore "$PENLAB_KEYSTORE" -storetype PKCS12 -alias penlab -keyalg RSA -keysize 3072 -validity 10000
read -rs -p 'Keystore password ' PENLAB_STOREPASS
export PENLAB_STOREPASS
python native/android/build.py
unset PENLAB_STOREPASS
```

A differently signed APK cannot update the distributed APK in place. Use a distinct application ID for a coexisting development build. The release signing key is excluded from this project.

## Verify the archives

From an unchanged checkout, `python research/check_release.py` verifies both package hashes, archive integrity, required components and every bundled app file against `docs/`. Locally rebuilt packages will have different hashes. For your own distribution, regenerate the local checksums with `python research/check_release.py --write` after rebuilding both files.

The browser flow and archive contents were checked. On-device tests for launch, system file selection, H.264 decoding, export and reopening an exported JSON are still pending.
