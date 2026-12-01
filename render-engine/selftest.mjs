import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {parseProfiles} from './irc-profiles.mjs';
for(const name of ['chat.html','control.html','radio.html']){
 const html=readFileSync(new URL(name,import.meta.url),'utf8');
 for(const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Script(m[1],{filename:name});
}
assert.deepEqual(parseProfiles(),[]);
assert.throws(()=>parseProfiles('[{"host":"localhost","channel":"#test","nick":"Test"}]'));
assert.throws(()=>parseProfiles('[{"host":"irc.chattersnet.nl","channel":"#radiocarousel","nick":"Test"}]'));
assert.equal(parseProfiles('[{"host":"irc.chattersnet.nl","channel":"#test","nick":"Test"}]').length,1);
console.log('Syntax and profile validation passed');

import {parseMetadata} from './radio.mjs';
assert.equal(parseMetadata({}),null);
assert.equal(parseMetadata({icestats:{source:[{listenurl:'https://example.com/other',title:'Wrong'},{listenurl:'https://example.com/stream',title:'Artist - Song',listeners:0,bitrate:128}]}}).title,'Song');
assert.equal(parseMetadata({icestats:{source:{title:'Track'}}}).listeners,null);
console.log('Radio metadata tests passed');
