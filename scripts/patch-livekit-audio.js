const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '../node_modules/@livekit/react-native/ios/AudioUtils.swift');
if (!fs.existsSync(file)) process.exit(0);
const source = fs.readFileSync(file, 'utf8');
const needle = 'let retCategory: AVAudioSession.Category = switch category {';
if (!source.includes(needle)) process.exit(0);
const fixed = `let retCategory: AVAudioSession.Category

        switch category {
        case "ambient":
            retCategory = .ambient
        case "soloAmbient":
            retCategory = .soloAmbient
        case "playback":
            retCategory = .playback
        case "record":
            retCategory = .record
        case "playAndRecord":
            retCategory = .playAndRecord
        case "multiRoute":
            retCategory = .multiRoute
        default:
            retCategory = .ambient
        }`;
const start = source.indexOf(needle);
const end = source.indexOf('return retCategory', start);
if (end === -1) {
  console.warn('LiveKit AudioUtils.swift changed; audio patch skipped');
  process.exit(0);
}
fs.writeFileSync(file, source.slice(0, start) + fixed + '\n        ' + source.slice(end));
console.log('patched LiveKit AudioUtils for Swift 5.0');
