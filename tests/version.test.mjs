import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('web, macOS metadata, native updater and Windows resources use one release version',()=>{
 const {version}=JSON.parse(read('package.json'));assert.match(version,/^\d+\.\d+\.\d+$/);
 assert(read('desktop-native/macos/Renderer/NativeUpdate.swift').includes('static let current = "'+version+'"'));
 assert(read('desktop-native/tools/build-macos.sh').includes('<key>CFBundleShortVersionString</key><string>'+version+'</string>'));
 assert(read('desktop-native/windows/version.hpp').includes('#define PDF_ANIMATOR_VERSION_STRING "'+version+'"'));
 assert(read('desktop-native/windows/setup.nsi').includes('VIProductVersion "'+version+'.0"'));
 assert(read('CHANGELOG.md').includes('## '+version));
});
