// 레포 루트의 assets/, data/를 복사하지 않고 그대로 쓴다
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const root = path.resolve(__dirname, '../..');
config.watchFolders = [path.join(root, 'assets'), path.join(root, 'data')];
// 레포 루트 파일(이미지)도 앱의 node_modules에서 react-native를 찾게 한다
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')];

module.exports = config;
