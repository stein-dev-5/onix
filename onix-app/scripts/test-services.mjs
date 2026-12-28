import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
async function load(file, replacements) {
    let source = readFileSync(new URL('../src/services/' + file, import.meta.url), 'utf8');
    for (const [from, to] of replacements)
        source = source.replace(from, to);
    const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
    return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}
const sockets = [];
class Socket {
    
    readyState = 0;
    sent = [];
    constructor() { sockets.push(this); }
    send(data) { this.sent.push(JSON.parse(data)); }
    close() { this.readyState = 3; this.onclose?.(); }
    open() { this.readyState = 1; this.onopen?.(); }
    event(data) { this.onmessage?.({ data: JSON.stringify({ type: 'signal', data }) }); }
}
Socket.OPEN = 1;
globalThis.WebSocket = Socket;
const rt = await load('realtime.ts', [["import { useEffect, useRef } from 'react';", "const useEffect=()=>{};const useRef=value=>({current:value});"], ["import { API_URL } from './http';", "const API_URL='https://isolated.test';"]]);
rt.connectRealtime('test-session');
const socket = sockets.at(-1);
rt.sendSignal({ type: 'signal', callId: 'a', kind: 'offer', sdp: 'test' });
assert.equal(socket.sent.length, 0);
socket.open();
assert.equal(socket.sent.length, 1);
socket.event({ callId: 'a', kind: 'offer', sdp: 'offer-before-route' });
socket.event({ callId: 'a', kind: 'ice', candidate: { candidate: 'early-ice' } });
socket.event({ callId: 'b', kind: 'offer', sdp: 'other-call' });
const got = [];
const off = rt.subscribeSignals('a', x => got.push(x));
assert.deepEqual(got.map(x => x.kind), ['offer', 'ice']);
socket.event({ callId: 'a', kind: 'answer', sdp: 'live' });
assert.equal(got.at(-1).sdp, 'live');
off();
const other = [];
rt.subscribeSignals('b', x => other.push(x));
assert.equal(other[0].sdp, 'other-call');
rt.disconnectRealtime();
rt.connectRealtime('new-session');
const leaked = [];
rt.subscribeSignals('a', x => leaked.push(x));
assert.equal(leaked.length, 0);
rt.disconnectRealtime();
print_log('PASS signaling: early offer/ICE, call isolation, outgoing readiness, session reset');
const valid = { versionCode: 9, versionName: 'next', apkUrl: 'https://isolated.test/app.apk', sha256: 'a'.repeat(64) };
let manifest = valid;
globalThis.fetch = async () => ({ ok: true, json: async () => manifest });
const updater = await load('apkUpdate.ts', [["import Constants from 'expo-constants';", "const Constants={expoConfig:{version:'1.2.0'}};"], ["import { NativeModules, Platform } from 'react-native';", "const Platform={OS:'android'};const NativeModules={ApkUpdater:{getVersionInfo:async()=>({versionCode:8,versionName:'1.2.0'})}};"]]);
assert.equal((await updater.checkForUpdate()).hasUpdate, true);
manifest = { ...valid, versionCode: 8 };
assert.equal((await updater.checkForUpdate()).hasUpdate, false);
for (const invalid of [{ ...valid, apkUrl: 'http://unsafe.test/a.apk' }, { ...valid, sha256: '' }, { ...valid, versionCode: -1 }]) {
    manifest = invalid;
    await assert.rejects(updater.fetchManifest());
}
print_log('PASS updater: version comparison, HTTPS enforcement, checksum and manifest validation');

const http = await load('http.ts', [
    ["import * as SecureStore from 'expo-secure-store';", "const SecureStore={setItemAsync:async()=>{}};"],
    ["import { Platform } from 'react-native';", "const Platform={OS:'android'};"],
]);
await http.saveToken('qa-session');
let request;
let result = { status: 200, body: '{"id":"operator"}' };
class NativeFile {
    constructor(uri) {
        this.uri = uri;
        this.exists = uri !== 'missing';
        this.size = uri === 'large' ? 11000000 : 1234;
    }
    async upload(url, options) {
        request = { uri: this.uri, url, options };
        return result;
    }
}
globalThis.testMedia = { ...http, NativeFile };
const { uploadFile } = await load('upload.ts', [
    ["import { File, UploadType } from 'expo-file-system';", "const {NativeFile:File}=globalThis.testMedia; const UploadType={MULTIPART:1};"],
    ["import { Platform } from 'react-native';", "const Platform={OS:'android'};"],
    ["from './http';", "= globalThis.testMedia;"],
    ["import { API_URL,", "const { API_URL,"],
]);
delete globalThis.testMedia;
for (const [path, name, mime] of [
    ['/me/avatar', 'photo.jpg', 'image/jpeg'],
    ['/me/voice', 'voice.m4a', 'audio/mp4'],
    ['/me/verification/documents', 'doc.pdf', 'application/pdf'],
]) {
    const uri = 'file:///cache/' + name;
    assert.equal((await uploadFile(path, uri, name, mime)).id, 'operator');
    assert.equal(request.uri, uri);
    assert.equal(request.url, http.API_URL + '/v1' + path);
    assert.equal(request.options.uploadType, 1);
    assert.equal(request.options.fieldName, 'file');
    assert.equal(request.options.mimeType, mime);
    assert.deepEqual(request.options.headers, { Authorization: 'Bearer qa-session' });
}
const send = uri => uploadFile('/me/voice', uri, 'voice.m4a', 'audio/mp4');
await assert.rejects(send('missing'), { code: 'file_unavailable' });
await assert.rejects(send('large'), { code: 'file_too_large' });
result = { status: 400, body: '{"error":{"code":"bad_request","message":"Неверный формат"}}' };
await assert.rejects(send('voice'), { status: 400, message: 'Неверный формат' });
result = { status: 413, body: '<html>Too large</html>' };
await assert.rejects(send('voice'), { status: 413, message: 'Файл слишком большой' });
let expired = false;
http.setUnauthorizedHandler(() => { expired = true; });
result = { status: 401, body: '' };
await assert.rejects(send('voice'), { status: 401 });
assert.equal(expired, true);
print_log('PASS uploads: native multipart, authorization, file limits and API errors');

function print_log(...values) { console.log(...values); }

const media = await load('mediaErrors.ts', []);
assert.match(media.mediaError({name:'NotFoundError',message:'Requested device not found'}, true), /Камера не найдена/);
assert.match(media.mediaError('No audio', true), /Микрофон не найден/);
assert.match(media.mediaError('Permission denied', false), /микрофону/);
assert.match(media.mediaError('NotReadableError', true), /Закройте приложения/);
assert.doesNotMatch(media.mediaError('Unexpected native failure', true), /[A-Za-z]/);
assert.throws(() => http.readResponse(502, {error:{message:'Bad gateway'}}), /Не удалось выполнить запрос/);
print_log('PASS localized media and network errors');
