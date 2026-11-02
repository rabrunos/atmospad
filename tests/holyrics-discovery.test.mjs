import assert from 'node:assert/strict';
import test from 'node:test';
import { getHolyricsDiscoveryCandidates, probeHolyricsHost, discoverHolyricsConnection } from '../src/holyrics/holyrics-discovery.js';

test('candidates remain on saved private /24 and prefer nearby new DHCP leases', () => {
  const hosts = getHolyricsDiscoveryCandidates(['192.168.1.34'], ['192.168.1.34']);
  assert.equal(hosts.length, 253);
  assert.deepEqual(hosts.slice(0, 6), ['192.168.1.33','192.168.1.35','192.168.1.32','192.168.1.36','192.168.1.31','192.168.1.37']);
  assert.ok(hosts.includes('192.168.1.57'));
  assert.ok(!hosts.includes('192.168.2.57'));
  assert.ok(!hosts.includes('192.168.1.0'));
  assert.ok(!hosts.includes('192.168.1.255'));
});

test('public, loopback, link local, malformed IPs and hostnames cannot launch a scan', () => {
  for (const value of ['8.8.8.8','127.0.0.1','169.254.2.5','192.168.1.255',
    '192.168.1.0','192.168.1.999','192.168.01.3','192.168.1.3:8000',
    'local.example','[::1]','172.32.0.2','10.3.4.999']) {
    assert.deepEqual(getHolyricsDiscoveryCandidates([value]), [], value);
  }
  assert.equal(getHolyricsDiscoveryCandidates(['10.7.8.10','172.31.3.5','192.168.9.4']).length, 508);
});

test('probe uses unauthenticated challenge, validates response, and sends no token', async () => {
  let seen;
  const found = await probeHolyricsHost('192.168.0.55',8091,{fetchImpl: async (url, options) => {
    seen={url,options};
    return { ok:true, async json() { return {status:'ok',data:{sid:'s1',nonce:'n1'}}; } };
  }});
  assert.equal(found,true);
  assert.equal(seen.url,'http://192.168.0.55:8091/api/Auth');
  assert.equal(seen.options.method,'POST');
  assert.equal(seen.options.credentials,'omit');
  assert.equal(seen.options.body,'{}');
  assert.ok(!JSON.stringify(seen).includes('secret-token'));
  assert.equal(await probeHolyricsHost('192.168.0.55',8091,{fetchImpl:async()=>({ok:true,json:async()=>({status:'ok',data:{sid:'s'}})})}),false);
  assert.equal(await probeHolyricsHost('8.8.8.8',8091,{fetchImpl:async()=>{throw new Error('should not probe')}}),false);
});

test('unreachable probing is bounded by AbortSignal timeout', async () => {
  const begin = performance.now();
  const result = await probeHolyricsHost('192.168.2.2',8091,{timeoutMs:30,
    fetchImpl:(_, options)=>new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))))
  });
  assert.equal(result,false);
  assert.ok(performance.now()-begin<400);
});

test('discovery skips non-Holyrics IPs, validates actual credentials, and finds changed IP', async () => {
  const attempted=[];
  const verified=[];
  const result = await discoverHolyricsConnection({
    hosts:['192.168.1.34'], excludedHosts:['192.168.1.34'],port:8091,
    probe:async host=>{attempted.push(host);return host==='192.168.1.35'||host==='192.168.1.57';},
    verifyHost:async host=>{verified.push(host);return host==='192.168.1.57'?{host,port:8091}:null;}
  });
  assert.deepEqual(result,{host:'192.168.1.57',port:8091});
  assert.deepEqual(verified,['192.168.1.35','192.168.1.57']);
  assert.ok(attempted.length <= 56);
});

test('discovery returns null on no response, supports time budget, and cancellation', async () => {
  assert.equal(await discoverHolyricsConnection({hosts:['192.168.2.45'],port:8091,probe:async()=>false,verifyHost:async()=>{throw new Error('unexpected')}}),null);
  const timeout=await discoverHolyricsConnection({hosts:['192.168.2.45'],port:8091,now:(()=>{let t=0;return()=>++t})(),budgetMs:3,probe:async()=>false,verifyHost:async()=>{throw new Error('unexpected')}});
  assert.equal(timeout,null);
  const controller=new AbortController();
  await assert.rejects(discoverHolyricsConnection({hosts:['192.168.2.45'],port:8091,signal:controller.signal,
    probe:async()=>{controller.abort();return false;}, verifyHost:async()=>{throw new Error('unexpected')}}),err=>err.kind==='canceled');
});
