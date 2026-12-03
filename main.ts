// MONSOON GP v2 — main.ts (entrypoint, TAHAP 1: pondasi & kontrak I/O)
// Kontrak kit: tulis output ke MAKEFUN_OUTPUT_DIR; JANGAN rmSync dir output
// (bind-mount grader); JANGAN path relatif ke file repo — semua input
// diselesaikan lewat import.meta.url. Dijalankan: `node main.ts`.
// Game balap arcade 8 mobil, 3 lap, trek Harbour Hairpin (basah, musim hujan).
// Mekanik sentral: BRAKE & BATTLE — rem 0,35-0,65 dtk sebelum turn-in, keluar
// tikungan lebih cepat; perebutan posisi vs 7 rival (racing line + rubber-band).

import { mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { killTest, runRace } from "./game/replay.ts";
import { buildShots } from "./game/shots.ts";
import { HARBOUR, CONTAINER_LOOP } from "./game/sim.ts";
import { buildDossier, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from "./vendor/makefun-game.ts";
void DOSSIER_MAX_BYTES; void DOSSIER_MAX_IMAGES; void GAME_PATH_MAX_BYTES; void INDEX_HTML_MAX_BYTES;

// Lokasi file ini (bukan cwd) — semua path repo diturunkan dari sini.
const HERE = dirname(fileURLToPath(import.meta.url));
void HERE;

const outDir = process.env.MAKEFUN_OUTPUT_DIR || join(process.cwd(), "output");
mkdirSync(outDir, { recursive: true });
mkdirSync(join(outDir, "screenshots"), { recursive: true });

// ---- Kill-test rem (item 1) + balapan penuh ----
const kt = killTest();
for (const c of kt) {
  console.log(`KILL-TEST ${c.cls}: ${c.wins}/10 ${c.pass ? "PASS" : "FAIL"} ` +
    `median time gain +${c.medianTimeGain.toFixed(2)}s, median exit gain +${c.medianExitGain.toFixed(1)} km/h`);
}
const race = runRace(HARBOUR, 42);
const raceLoop = runRace(CONTAINER_LOOP, 7);
console.log(`RACE Harbour: player P${race.playerRank} ${race.playerTime.toFixed(3)}s, best lap ${race.playerBestLap.toFixed(3)}s`);
console.log(`RACE Container Loop: player P${raceLoop.playerRank} ${raceLoop.playerTime.toFixed(3)}s`);

// ---- Contact sheet 4 frame (item 5) ----
const shots = buildShots(outDir, race, raceLoop);
for (const s of shots) {
  console.log(`SHOT ${s.label}: POS ${s.pos}/8 LAP ${s.lap}/3 speed ${Math.round(s.speedKmh)} km/h, ` +
    `${s.carsVisible} mobil terlihat, pemain ${s.playerPx}px — ${s.note}`);
}

// ---- Telemetri + hasil balapan (data replay nyata) ----
writeFileSync(join(outDir, "telemetry.json"), JSON.stringify({
  game: "MONSOON GP v2", mechanic: "BRAKE & BATTLE",
  killTest: kt.map((c) => ({
    class: c.cls, wins: c.wins, of: 10, pass: c.pass,
    medianTimeGainS: +c.medianTimeGain.toFixed(2), medianExitGainKmh: +c.medianExitGain.toFixed(1),
    pairs: c.pairs.map((p) => ({ seed: p.seed, earlyS: +p.early.timeEntryExit.toFixed(2), lateS: +p.late.timeEntryExit.toFixed(2), earlyExitKmh: +p.early.exitKmh.toFixed(1), lateExitKmh: +p.late.exitKmh.toFixed(1) })),
  })),
  race: {
    track: race.track, playerTimeS: +race.playerTime.toFixed(3), playerRank: race.playerRank,
    bestLapS: +race.playerBestLap.toFixed(3),
    telemetry: race.telemetry, standings: race.standings,
  },
  shots,
}, null, 2));

// ---- Game yang bisa dimainkan (index.html mandiri, didefinisikan di bawah) ----
// (ditulis di akhir file agar tidak kena TDZ)
console.log(`OK output -> ${outDir}`);
// ---- Game playable mandiri (ditulis di sesi ini; trek + kelas sama dengan sim) ----
const INDEX_HTML = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>MONSOON GP v2 — Brake &amp; Battle</title>
<style>body{margin:0;background:#0d1420;color:#eef;font-family:monospace}canvas{display:block;margin:0 auto;background:#0d1420}
#hud{width:1280px;margin:8px auto;text-align:center;font-size:15px}
b{color:#ffd23f}.teal{color:#40e0d0}</style></head>
<body><div id="hud"><b>MONSOON GP v2</b> — Harbour Hairpin — <span class="teal">BRAKE &amp; BATTLE</span> — rem 0,35-0,65 dtk SEBELUM turn-in, keluar tikungan lebih cepat. Kontrol: <b>Atas</b> gas, <b>Bawah/Spasi</b> rem, <b>Kiri/Kanan</b> geser jalur. 8 mobil, 3 lap.</div>
<canvas id="c" width="1280" height="720"></canvas>
<div id="hud">Screenshot: <a href="screenshots/01-exit-battle.png">01 Exit Battle</a> | <a href="screenshots/02-eight-car-launch.png">02 Launch</a> | <a href="screenshots/03-second-circuit-battle.png">03 Second Circuit</a> | <a href="screenshots/04-classified-finish.png">04 Finish</a> — Telemetri: <a href="telemetry.json">telemetry.json</a></div>
<script>
var cv=document.getElementById("c"),ctx=cv.getContext("2d");
var PTS=[[0,0],[90,0],[180,0],[205,15],[210,35],[200,55],[175,68],[90,70],[0,70],[-25,55],[-30,35],[-20,15],[-5,2]];
var CUM=[0];for(var i=1;i<=PTS.length;i++){var a=PTS[i-1],b=PTS[i%PTS.length];CUM.push(CUM[i-1]+Math.hypot(b[0]-a[0],b[1]-a[1]));}
var L=CUM[PTS.length];
var CORNERS=[{sE:187.8,sX:271.8,cap:62,name:"East Hairpin"},{sE:415,sX:495,cap:68,name:"West Hairpin"}];
function ptAt(s,lat){s=((s%L)+L)%L;var i=0;while(i<PTS.length-1&&CUM[i+1]<s)i++;var a=PTS[i],b=PTS[(i+1)%PTS.length];var seg=CUM[i+1]-CUM[i]||1,f=(s-CUM[i])/seg;var dx=b[0]-a[0],dy=b[1]-a[1],ln=Math.hypot(dx,dy)||1;return{x:a[0]+dx*f+(-dy/ln)*lat,y:a[1]+dy*f+(dx/ln)*lat};}
var NAMES=["YONO","ARUN","MIRA","DARA","BIMO","SARI","REZA","KALA"];
var COLORS=["#ffd23f","#ff5a3c","#2ec4ff","#7CFC66","#ff8ad8","#ffffff","#9b7bff","#ff9f1c"];
var TOP=[55,59,55,52,59,52,55,52],ACC=[10,11.5,10,9,11.5,9,10,9],BRK=[12,14,12,10.5,14,10.5,12,10.5];
var cars=[];for(var k=0;k<8;k++){cars.push({n:k,s:-8-Math.floor(k/2)*7-(k%2)*3.5,v:0,lat:(k%3-1)*2.2,lap:1,cp:1,fin:0,best:0,last:0,ss:0,wide:0,brk:false,drift:false});}
var keys={},t=0,phase="count",countT=0,exitKmh=0,exitGot=false,s1d=0,finished=false;
var cam={cx:90,cy:35,sc:4.4};
addEventListener("keydown",function(e){keys[e.key]=true;if(e.key===" "||e.key.indexOf("Arrow")===0)e.preventDefault();});
addEventListener("keyup",function(e){keys[e.key]=false;});
function cornerAhead(s){var sm=((s%L)+L)%L,best=null;for(var i=0;i<CORNERS.length;i++){var d=(CORNERS[i].sE-sm+L)%L;if(!best||d<best.d)best={c:CORNERS[i],d:d};}return best;}
function inCorner(s){var sm=((s%L)+L)%L;for(var i=0;i<CORNERS.length;i++){var c=CORNERS[i];if(sm>=c.sE&&sm<=c.sX)return c;}return null;}
function step(car,dt,player){
 var sm=((car.s%L)+L)%L,ah=cornerAhead(sm),co=inCorner(sm);
 var top=TOP[car.n],target=top,braking=false;
 if(ah){var cap=ah.c.cap/3.6,v=car.v;var dB=Math.max(0,(v*v-cap*cap)/(2*BRK[car.n]));
  var thr=player?(dB+v*0.5):dB*0.55;
  if(ah.d<=thr&&v>cap){braking=true;target=cap;}else if(ah.d<25)target=Math.min(target,cap*1.15);}
 if(co){var al=((co.sX-co.sE)%L);var di=((sm-co.sE)+L)%L;if(di<=al/2)target=Math.min(target,co.cap/3.6);}
 car.brk=braking;
 if(player&&!keys["ArrowUp"]&&!keys["ArrowDown"]&&!keys[" "])target=Math.min(target,car.v);
 if(braking||(player&&(keys["ArrowDown"]||keys[" "])))car.v=Math.max(30/3.6,car.v-BRK[car.n]*dt);
 else if(car.v<target)car.v=Math.min(target,car.v+ACC[car.n]*dt);
 else if(car.v>target)car.v=Math.max(target,car.v-BRK[car.n]*0.5*dt);
 car.drift=false;
 if(co){var cap2=co.cap/3.6,al2=((co.sX-co.sE)%L),di2=((sm-co.sE)+L)%L;
  if(di2<=al2/2&&car.v>cap2*1.02&&!car.wide)car.wide=1;
  if(car.v>cap2*0.8)car.drift=true;}
 var prog=car.v;
 if(car.wide){if(co){var al3=((co.sX-co.sE)%L),di3=((sm-co.sE)+L)%L;if(di3>al3*0.75)car.wide=0;}
  if(car.wide){car.v=Math.max(co?co.cap*0.70/3.6:14,car.v-BRK[car.n]*1.6*dt);prog=car.v*0.62;}}
 if(player){if(keys["ArrowLeft"])car.lat=Math.max(-4.2,car.lat-6*dt);if(keys["ArrowRight"])car.lat=Math.min(4.2,car.lat+6*dt);}
 else car.lat+=(0-car.lat)*0.4*dt;
 car.s+=prog*dt;
 var cpL=L/8,ci=Math.floor((((car.s%L)+L)%L)/cpL);
 if(ci===car.cp%8){car.cp++;if(car.cp%8===0){var lt=t-car.ss;car.last=lt;if(!car.best||lt<car.best)car.best=lt;car.ss=t;car.lap++;}if(car.cp>=24&&!car.fin)car.fin=t;}
}
function rank(){var o=cars.slice().sort(function(a,b){if(a.fin&&b.fin)return a.fin-b.fin;if(a.fin)return -1;if(b.fin)return 1;return b.s-a.s;});return o;}
function draw(){
 ctx.fillStyle="#0d1420";ctx.fillRect(0,0,1280,720);
 ctx.fillStyle="#12203a";ctx.fillRect(0,0,1280,150);
 var sc=cam.sc,ox=640-cam.cx*sc,oy=360-cam.cy*sc;
 function X(x){return ox+x*sc;} function Y(y){return oy+y*sc;}
 ctx.strokeStyle="#26324a";ctx.lineWidth=11*sc;ctx.lineJoin="round";ctx.beginPath();
 for(var i=0;i<=PTS.length;i++){var p=PTS[i%PTS.length];if(i===0)ctx.moveTo(X(p[0]),Y(p[1]));else ctx.lineTo(X(p[0]),Y(p[1]));}ctx.stroke();
 ctx.strokeStyle="#3d4c68";ctx.lineWidth=1.5;ctx.setLineDash([14,18]);ctx.beginPath();
 for(var i=0;i<=PTS.length;i++){var p=PTS[i%PTS.length];if(i===0)ctx.moveTo(X(p[0]),Y(p[1]));else ctx.lineTo(X(p[0]),Y(p[1]));}ctx.stroke();ctx.setLineDash([]);
 for(var i=0;i<CORNERS.length;i++){var c=CORNERS[i];for(var k=0;k<14;k++){var s=c.sE+((c.sX-c.sE))*k/14;var p=ptAt(s,6.2);ctx.fillStyle=k%2?"#f0f0f0":"#d63031";ctx.beginPath();ctx.arc(X(p.x),Y(p.y),Math.max(2,sc*0.55),0,7);ctx.fill();}}
 var cont=[[150,-26,26,9,"#ff7a1a"],[185,-26,22,9,"#00b4b4"],[30,92,30,9,"#00b4b4"],[70,92,24,9,"#ff7a1a"]];
 for(var i=0;i<cont.length;i++){var b=cont[i];ctx.fillStyle=b[4];ctx.fillRect(X(b[0]),Y(b[1]),b[2]*sc,b[3]*sc);}
 var o=rank();
 for(var i=0;i<cars.length;i++){var car=cars[i];var p=ptAt(car.s,car.lat);var p2=ptAt(car.s+2,car.lat);
  var ang=Math.atan2(Y(p2.y)-Y(p.y),X(p2.x)-X(p.x));
  ctx.save();ctx.translate(X(p.x),Y(p.y));ctx.rotate(ang);
  ctx.fillStyle=COLORS[car.n];ctx.fillRect(-2.2*sc,-1.0*sc,4.4*sc,2.0*sc);
  ctx.fillStyle="#141e2c";ctx.fillRect(-0.4*sc,-0.8*sc,1.2*sc,1.6*sc);
  if(car.brk){ctx.fillStyle="#ff281e";ctx.fillRect(-2.2*sc,-0.9*sc,0.5*sc,1.8*sc);}
  ctx.restore();
  if(car.n===0){ctx.fillStyle="#ffd23f";ctx.beginPath();ctx.moveTo(X(p.x),Y(p.y)-2.6*sc);ctx.lineTo(X(p.x)-7,Y(p.y)-2.6*sc-12);ctx.lineTo(X(p.x)+7,Y(p.y)-2.6*sc-12);ctx.fill();}}
 var pl=cars[0],rk=o.indexOf(pl)+1;
 ctx.fillStyle="rgba(8,12,18,0.85)";ctx.fillRect(0,0,1280,64);
 ctx.fillStyle="#ffd23f";ctx.font="bold 30px monospace";ctx.fillText("POS "+rk+"/8",24,44);
 ctx.fillStyle="#eef";ctx.fillText("LAP "+Math.min(pl.lap,3)+"/3",300,44);
 ctx.fillText("SPEED "+Math.round(pl.v*3.6)+" KM/H",520,44);
 ctx.fillStyle="#40e0d0";ctx.font="bold 24px monospace";ctx.fillText("BEST "+(pl.best?pl.best.toFixed(2):"--"),900,42);
 ctx.fillStyle="rgba(8,12,18,0.78)";ctx.fillRect(24,84,340,110);
 ctx.fillStyle="#40e0d0";ctx.font="bold 15px monospace";ctx.fillText("TELEMETRY - BRAKE & BATTLE",36,106);
 ctx.fillStyle="#eef";ctx.font="18px monospace";
 ctx.fillText("S1 DELTA "+(s1d<=0?s1d.toFixed(2):"+"+s1d.toFixed(2))+" S",36,134);
 ctx.fillText("EXIT SPEED "+Math.round(exitKmh)+" KM/H",36,160);
 ctx.fillText("SECTOR GAIN +"+(8-rk)+" POS",36,186);
 ctx.fillStyle="#eef";ctx.font="bold 18px monospace";ctx.fillText("HARBOUR HAIRPIN - MONSOON GP",24,700);
 if(phase==="count"){ctx.fillStyle="#ffd23f";ctx.font="bold 150px monospace";ctx.fillText(countT>2?"GO!":String(3-Math.floor(countT)),560,400);}
 if(finished){ctx.fillStyle="rgba(8,12,18,0.8)";ctx.fillRect(240,140,800,440);
  ctx.fillStyle="#ffd23f";ctx.font="bold 34px monospace";ctx.fillText("MONSOON GP - CLASSIFIED",280,200);
  ctx.fillStyle="#eef";ctx.font="20px monospace";
  for(var i=0;i<o.length;i++){var c=o[i];ctx.fillText((i+1)+". #"+(c.n===0?7:[11,23,34,45,52,63,88][c.n-1])+" "+NAMES[c.n],280,250+i*36);ctx.fillText(c.fin?c.fin.toFixed(3)+" s":"DNF",700,250+i*36);}
  ctx.fillText("Tekan R untuk balapan lagi.",280,540);}
 var pp=ptAt(pl.s,pl.lat);cam.cx+=(pp.x-cam.cx)*0.06;cam.cy+=(pp.y-cam.cy)*0.06;
}
var last=performance.now();
function loop(now){
 var dt=Math.min(0.05,(now-last)/1000);last=now;
 if(phase==="count"){countT+=dt;if(countT>=3){phase="race";for(var i=0;i<cars.length;i++)cars[i].ss=0;}}
 else if(!finished){
  t+=dt;
  for(var i=0;i<cars.length;i++){var car=cars[i];
   if(!car.fin){var gap=(cars[0].s-car.s)/Math.max(1,car.v);var rub=i===0?0:Math.max(-0.6,Math.min(0.6,gap*0.15));var sv=TOP[i];TOP[i]=sv*(1+rub*0.02);step(car,dt,i===0);TOP[i]=sv;}}
  var pl=cars[0];
  if(!exitGot&&pl.lap===2){var sm=((pl.s%L)+L)%L;if(sm>=271.8&&sm<280){exitKmh=pl.v*3.6;exitGot=true;}}
  if(pl.best&&pl.last)s1d=pl.last-pl.best;
  if(cars.every(function(c){return c.fin;}))finished=true;
 }
 draw();requestAnimationFrame(loop);
}
addEventListener("keydown",function(e){if(e.key==="r"||e.key==="R")location.reload();});
requestAnimationFrame(loop);
</script></body></html>`;

// ---- Tulis index.html SETELAH INDEX_HTML didefinisikan (hindari TDZ) ----
writeFileSync(join(outDir, "index.html"), INDEX_HTML);
console.log("index.html written");

// ---- Dossier (WAJIB: juri membandingkan entri lewat /output/dossier.json) ----
// buildDossier membaca out/game/ (index.html playable) + out/screenshots/
// (tepat 4 frame; contact sheet tinggal di root output agar tidak kena cap
// max 4 screenshot). Caps persis seperti main.ts v1 / gate.json scorer.
mkdirSync(join(outDir, "game"), { recursive: true });
writeFileSync(join(outDir, "game", "index.html"), INDEX_HTML);
const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(outDir, "dossier.json"), buildDossier(outDir, DOSSIER_CAPS));
  console.log("dossier.json written");
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: buildDossier refuses: ${err.message}`);
  process.exitCode = 1;
}
