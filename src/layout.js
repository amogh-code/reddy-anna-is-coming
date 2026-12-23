// Which opening goes in which bay of a wall. The shader (KIND) and the geometry builder (kind) must agree exactly.
export const uh = (a, b) => { let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return (h ^ (h >>> 16)) >>> 0; };
export const uf = h => (h & 65535) / 65535;
export const BAY = [3.1, 3.2, 3.4, 3.6, 1.6, 6, 3.4, 3.2, 4, 3.6, 3.8, 5, 3.2, 4, 6, 7, 6, 4];
// kinds: 0 blank, 1 window, 2 wide window, 3 balcony door, 4 shop, 5 glass wall, 6 bathroom vent, 7 open parking, 8 front door, 9 roller door, 10 arched window, 11 open frame (unfinished)
export function kind(st, front, party, i, j, n, fl, sd) {
  if (party) return 0; const r = uf(uh(Math.imul(sd, 131) + i, j)), c = uf(uh(Math.imul(sd, 77) + i, 999)), w = uf(uh(sd, 555));
  if (st === 4) return j === 0 && front && (i % 5) === 2 ? 8 : 5;
  if (st === 15) return j === 0 && front ? 5 : r < .3 ? 5 : 0;
  if (st === 10) return 11;
  if (st === 5 || st === 11) return j === 0 && front && r < .55 ? 9 : j > 0 && r < .5 ? 6 : 0;
  if (st >= 7 && st <= 9) return j === 0 && front && i === (n >> 1) ? 8 : r < .8 ? 10 : 0;
  if (st === 14 || st === 16) return 0;
  if (st === 3) { if (front && j === 0) return 4; if (front) return w < .3 ? 5 : c < .16 ? 3 : r < .95 ? 2 : 0; return c < .5 ? (r < .85 ? 1 : 0) : c < .68 ? 6 : 0; }
  if (st === 2) { if (j === 0) return 7; return c < .4 ? 3 : c < .86 ? 2 : 6; }
  if (st === 6 || st === 13) return j === 0 && front && i === (n >> 1) ? 8 : 2;
  if (front) { if (j === 0) { if (st === 1 && fl > 2) return 7; return i === (uh(sd, 71) % n) ? 8 : r < .85 ? 2 : 0; } return c < .4 ? 3 : r < .92 ? (c < .72 ? 2 : 1) : 0; }
  return c < .52 ? (r < .92 ? 1 : 0) : c < .70 ? 6 : 0;
}
export const KIND = `
uint uh(uint a,uint b){uint h=a*374761393u+b*668265263u;h=(h^(h>>13))*1274126177u;return h^(h>>16);}
float uf(uint h){return float(h&65535u)/65535.;}
int kind(int st,bool front,bool party,int i,int j,int n,int fl,uint sd){
  if(party)return 0;float r=uf(uh(sd*131u+uint(i),uint(j))),c=uf(uh(sd*77u+uint(i),999u)),w=uf(uh(sd,555u));
  if(st==4)return j==0&&front&&(i%5)==2?8:5;
  if(st==15)return j==0&&front?5:r<.3?5:0;
  if(st==10)return 11;
  if(st==5||st==11)return j==0&&front&&r<.55?9:j>0&&r<.5?6:0;
  if(st>=7&&st<=9)return j==0&&front&&i==(n>>1)?8:r<.8?10:0;
  if(st==14||st==16)return 0;
  if(st==3){if(front&&j==0)return 4;if(front)return w<.3?5:c<.16?3:r<.95?2:0;return c<.5?(r<.85?1:0):c<.68?6:0;}
  if(st==2){if(j==0)return 7;return c<.4?3:c<.86?2:6;}
  if(st==6||st==13)return j==0&&front&&i==(n>>1)?8:2;
  if(front){if(j==0){if(st==1&&fl>2)return 7;return i==int(uh(sd,71u)%uint(n))?8:r<.85?2:0;}return c<.4?3:r<.92?(c<.72?2:1):0;}
  return c<.52?(r<.92?1:0):c<.70?6:0;}
// opening: half width, half height, centre height within the storey (all metres); bw bay width, fh storey height
vec3 opening(int k,float bw,float fh){
  if(k==1)return vec3(.62,.62,min(1.55,fh*.52));if(k==2)return vec3(min(1.0,bw*.36),.66,min(1.55,fh*.52));if(k==3)return vec3(min(1.1,bw*.36),1.06,1.08);
  if(k==4)return vec3(bw*.46,min(1.32,fh*.44),min(1.34,fh*.45));if(k==5)return vec3(bw*.485,fh*.40,fh*.52);if(k==6)return vec3(.32,.24,fh*.70);
  if(k==7)return vec3(bw*.44,fh*.44,fh*.44);if(k==8)return vec3(min(.62,bw*.4),1.07,1.09);if(k==9)return vec3(bw*.40,min(1.7,fh*.44),min(1.7,fh*.44));if(k==10)return vec3(.5,.95,fh*.5);
  if(k==11)return vec3(bw*.45,fh*.44,fh*.45);return vec3(0.);}
`;
export function opening(k, bw, fh) { switch (k) { case 1: return [.62, .62, Math.min(1.55, fh * .52)]; case 2: return [Math.min(1, bw * .36), .66, Math.min(1.55, fh * .52)]; case 3: return [Math.min(1.1, bw * .36), 1.06, 1.08]; case 4: return [bw * .46, Math.min(1.32, fh * .44), Math.min(1.34, fh * .45)]; case 5: return [bw * .485, fh * .4, fh * .52]; case 6: return [.32, .24, fh * .7]; case 7: return [bw * .44, fh * .44, fh * .44]; case 8: return [Math.min(.62, bw * .4), 1.07, 1.09]; case 9: return [bw * .4, Math.min(1.7, fh * .44), Math.min(1.7, fh * .44)]; case 10: return [.5, .95, fh * .5]; case 11: return [bw * .45, fh * .44, fh * .45]; } return [0, 0, 0]; }
// Paint: what people in Bengaluru actually put on walls.
const hx = s => s.split(' ').map(h => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4), 16)]);
export const PAINT = {
  house: hx('f2e6c9 f5dfa8 efc98f f0b98d e9a48a f3d6d0 e6b8c0 d9e6c8 bcd9b4 a9d0c4 bfd8e6 a7c1de c9bfe0 f4f1e6 e9e4d6 d8d2c3 f6e27a f2a65a c97b5a b9d36f 8fc3b0 e8e8e8 d5c4a1 c4a98b'),
  apt: hx('efe7d6 e8dcc4 f3efe6 d9cdb8 e3c9a8 d8b594 c9d3d6 e6e3dc f0d9b5 cdbfae b98f74 dfe3e2'),
  shop: hx('ece6da d9d9d4 c9ccd0 f0e3bf e2b48c b7c7cf 9fb3bd d98f6a f1f0ec b8b0a2 8a939b e4c45f'),
  office: hx('5f7f92 4e6a78 6c8c93 577a86 7d8f96 3f5866 88a0a4 5b7d74'),
  shed: hx('8fa3b0 6f8fae b7b9b8 9aa58e a99f90 7f8d97 c2c6c6'),
  inst: hx('e9dfc4 d9b48a c98663 efe9dc b7553f e6cf9b d7d3c7'),
  holy: hx('f4e3a1 f0c0a0 f7f2e4 e8a27c d7e4ee f2f2ee'), raw: hx('a9a59c b0aba1 9c988f'), brick: hx('a5563b 9b4c36 b1664a'), old: hx('e8dcc0 dccfb3 efe6d0 c9b591'),
};
export const PAL = [PAINT.house, PAINT.house, PAINT.apt, PAINT.shop, PAINT.office, PAINT.shed, PAINT.inst, PAINT.holy, PAINT.holy, PAINT.holy, PAINT.raw, PAINT.shed, PAINT.old, PAINT.inst, PAINT.shop, PAINT.shop, PAINT.shop, PAINT.inst];
export const BM = { plaster: 0, rail: 1, sheet: 2, ac: 3, sign: 4, glass: 5, shutter: 6, wood: 7, black: 8, cloth: 9, crate: 10, solar: 11, brick: 12, granite: 13, hoard: 14, metal: 15, concrete: 16, kerb: 17, barrier: 18, paving: 19, deck: 20, green: 21, tin: 22, bulb: 23, trackbed: 24, white: 25, lampglow: 26, thatch: 27 };
