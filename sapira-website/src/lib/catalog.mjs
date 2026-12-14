export const api = 'https://api.sapiraplayer.com/api/v1/latest?channel=stable';
const base = 'https://download.sapiraplayer.com/dl';
const entry = (slot,platform,version,name,label) => ({slot,platform,version,name,label,url:`${base}/v${version}/${name}`,checksumsUrl:`${base}/v${version}/SHA256SUMS.txt`});
export const packages = [
 entry('macos:arm64:dmg','macos','0.2.5','Sapira-Media-Player-0.2.5-arm64.dmg','Apple Silicon · DMG'),
 entry('macos:x64:dmg','macos','0.2.5','Sapira-Media-Player-0.2.5-x64.dmg','Intel · DMG'),
 entry('windows:x64:installer','windows','0.2.5','Sapira-Media-Player-Setup-0.2.5-x64.exe','Setup · x64'),
 entry('windows:x64:portable','windows','0.2.5','Sapira-Media-Player-Portable-0.2.5-x64.exe','Portable · x64'),
 entry('linux:amd64:deb','linux','0.2.5','Sapira-Media-Player-0.2.5-amd64.deb','DEB · AMD64'),
 entry('linux:x86_64:appimage','linux','0.2.5','Sapira-Media-Player-0.2.5-x86_64.AppImage','AppImage · x86_64'),
 entry('android:universal:apk','android','0.1.12','Sapira-Media-Player-Full-0.1.12-android.apk','Full · APK')
];
