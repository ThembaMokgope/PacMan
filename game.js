/* Maze Chomp 2D
   Flat maze, simple round characters and frame-interpolated movement.
   No external libraries or internet connection required.
*/
const MAP=[
'###################',
'#........#........#',
'#.##.###.#.###.##.#',
'#o##.###.#.###.##o#',
'#.................#',
'#.##.#.#####.#.##.#',
'#....#...#...#....#',
'####.###.#.###.####',
'#......     ......#',
'#.##.###   ###.##.#',
'#o...#.......#...o#',
'###.#.#.###.#.#.###',
'#...#...#.#...#...#',
'#.#####.#.#.#####.#',
'#.................#',
'#.##.###.#.###.##.#',
'###################'
];
const TILE=28, STEP_MS=260;
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
const WIDTH=MAP[0].length,HEIGHT=MAP.length;
const directionVectors={up:{x:0,y:-1},down:{x:0,y:1},left:{x:-1,y:0},right:{x:1,y:0}};
const playerStart={x:9,y:14};
const enemyStarts=[{x:2,y:1,color:'#ed4d58'},{x:7,y:1,color:'#ef89c9'},{x:15,y:1,color:'#52c7f1'}];
let maze=MAP.map(row=>row.split(''));
let dots=new Set(),powerDots=new Set(),player,enemies=[];
let score=0,lives=3,level=1,best=0,powerTicks=0,invincibleTicks=0;
let direction='left',wanted='left',running=false,paused=false;
let lastTime=0,elapsed=0,frameId=0,touchStart=null;
try{best=Number(localStorage.getItem('mazeChompSmoothBest'))||0;}catch(e){}
$('best').textContent=best;
const key=(x,y)=>`${x},${y}`;
const isWall=(x,y)=>y<0||y>=HEIGHT||x<0||x>=WIDTH||maze[y][x]==='#';
const neighbours=(x,y)=>Object.keys(directionVectors).filter(d=>!isWall(x+directionVectors[d].x,y+directionVectors[d].y));

// A traditional corridor maze with long walls, corners and junctions.
// Open only the dead ends, keeping the maze challenging but navigable.
function makeLoopMaze(){
  maze=MAP.map(row=>row.split(''));
  let changed=true;
  while(changed){
    changed=false;
    for(let y=1;y<HEIGHT-1;y++)for(let x=1;x<WIDTH-1;x++){
      if(isWall(x,y)||neighbours(x,y).length!==1)continue;
      const options=Object.values(directionVectors)
        .map(d=>({x:x+d.x,y:y+d.y}))
        .filter(p=>p.x>0&&p.x<WIDTH-1&&p.y>0&&p.y<HEIGHT-1&&isWall(p.x,p.y));
      // Prefer opening into an existing corridor rather than an isolated wall.
      options.sort((a,b)=>neighbours(b.x,b.y).length-neighbours(a.x,a.y).length);
      if(options.length){
        const opening=options[0];
        maze[opening.y][opening.x]='.';
        changed=true;
      }
    }
  }
}
function resetDots(){
  dots.clear();powerDots.clear();
  maze.forEach((row,y)=>row.forEach((ch,x)=>{
    if(ch==='.')dots.add(key(x,y));
    if(ch==='o')powerDots.add(key(x,y));
  }));
  // Do not hide dots underneath the player or enemies at spawn.
  [playerStart,...enemyStarts].forEach(p=>{dots.delete(key(p.x,p.y));powerDots.delete(key(p.x,p.y));});
}
function createCharacter(start){return {...start,previousX:start.x,previousY:start.y};}
function resetPositions(){
  player=createCharacter(playerStart);
  enemies=enemyStarts.map(start=>({...createCharacter(start),home:{x:start.x,y:start.y},direction:'left'}));
  direction='left';wanted='left';invincibleTicks=8;
}
function updateStats(){
  $('score').textContent=score;$('lives').textContent=lives;$('level').textContent=level;
  if(score>best){best=score;$('best').textContent=best;try{localStorage.setItem('mazeChompSmoothBest',String(best));}catch(e){}}
}
function overlay(title,text,button){$('overlayTitle').textContent=title;$('overlayText').textContent=text;$('play').textContent=button;$('overlay').hidden=false;}
function start(){
  score=0;lives=3;level=1;powerTicks=0;elapsed=0;lastTime=0;
  makeLoopMaze();resetDots();resetPositions();running=true;paused=false;
  $('overlay').hidden=true;$('status').textContent='Collect all dots';updateStats();
  if(!frameId)frameId=requestAnimationFrame(frame);
}
function end(){running=false;$('status').textContent='Game over';overlay('GAME OVER',`You scored ${score} points.`,'PLAY AGAIN');}
function collision(){
  for(const enemy of enemies){
    if(enemy.x!==player.x||enemy.y!==player.y)continue;
    if(powerTicks>0){
      score+=200;Object.assign(enemy,createCharacter(enemy.home));updateStats();
    }else if(invincibleTicks<=0){
      lives--;updateStats();powerTicks=0;
      if(lives<=0){end();return true;}
      resetPositions();$('status').textContent='Life lost';return true;
    }
  }
  return false;
}
function moveEnemy(enemy){
  const reverse={up:'down',down:'up',left:'right',right:'left'};
  const choices=neighbours(enemy.x,enemy.y);
  const nonReverse=choices.filter(d=>d!==reverse[enemy.direction]);
  const available=nonReverse.length?nonReverse:choices;
  if(!available.length)return;
  let selected;
  if(Math.random()<.65){
    selected=available.slice().sort((a,b)=>{
      const distance=d=>{
        const v=directionVectors[d];return Math.abs(enemy.x+v.x-player.x)+Math.abs(enemy.y+v.y-player.y);
      };
      return powerTicks>0?distance(b)-distance(a):distance(a)-distance(b);
    })[0];
  }else selected=available[Math.floor(Math.random()*available.length)];
  const vector=directionVectors[selected];
  enemy.previousX=enemy.x;enemy.previousY=enemy.y;
  enemy.x+=vector.x;enemy.y+=vector.y;enemy.direction=selected;
}
function step(){
  if(invincibleTicks>0)invincibleTicks--;
  if(powerTicks>0)powerTicks--;
  const request=directionVectors[wanted];
  if(!isWall(player.x+request.x,player.y+request.y))direction=wanted;
  const vector=directionVectors[direction];
  player.previousX=player.x;player.previousY=player.y;
  if(!isWall(player.x+vector.x,player.y+vector.y)){player.x+=vector.x;player.y+=vector.y;}
  const position=key(player.x,player.y);
  if(dots.delete(position)){score+=10;updateStats();}
  if(powerDots.delete(position)){score+=50;powerTicks=48;$('status').textContent='Power mode';updateStats();}
  if(collision())return;
  for(const enemy of enemies){moveEnemy(enemy);if(collision())return;}
  if(dots.size===0&&powerDots.size===0){
    level++;powerTicks=0;resetDots();resetPositions();updateStats();$('status').textContent=`Level ${level}`;
  }
}
function circle(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}
function render(alpha){
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#071321';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.save();ctx.translate((canvas.width-WIDTH*TILE)/2,(canvas.height-HEIGHT*TILE)/2);
  for(let y=0;y<HEIGHT;y++)for(let x=0;x<WIDTH;x++){
    const px=x*TILE,py=y*TILE;
    if(isWall(x,y)){
      ctx.fillStyle='#1758b9';ctx.fillRect(px+1,py+1,TILE-2,TILE-2);
      ctx.strokeStyle='#68b7ff';ctx.lineWidth=1.5;ctx.strokeRect(px+2,py+2,TILE-4,TILE-4);
    }else{
      ctx.fillStyle='#0d2032';ctx.fillRect(px,py,TILE,TILE);
      if(dots.has(key(x,y)))circle(px+14,py+14,3,'#ffdfa0');
      if(powerDots.has(key(x,y)))circle(px+14,py+14,7,'#ffb83b');
    }
  }
  const position=c=>({x:(c.previousX+(c.x-c.previousX)*alpha)*TILE+TILE/2,y:(c.previousY+(c.y-c.previousY)*alpha)*TILE+TILE/2});
  for(const enemy of enemies){const p=position(enemy);circle(p.x,p.y,10,powerTicks>0?'#3e72f9':enemy.color);}
  if(!(invincibleTicks>0&&Math.floor(performance.now()/150)%2===0)){
    const p=position(player);circle(p.x,p.y,11,'#ffda21');
  }
  ctx.restore();
}
function frame(time){
  frameId=requestAnimationFrame(frame);
  if(!lastTime)lastTime=time;
  const delta=Math.min(time-lastTime,100);lastTime=time;
  if(running&&!paused){
    elapsed+=delta;
    const interval=Math.max(170,STEP_MS-(level-1)*7);
    while(elapsed>=interval&&running){step();elapsed-=interval;}
  }
  render(running&&!paused?Math.min(1,elapsed/Math.max(170,STEP_MS-(level-1)*7)):1);
}
function pause(){
  if(!running)return;
  paused=!paused;elapsed=0;
  if(paused)overlay('PAUSED','Press Resume or Space to continue','RESUME');
  else $('overlay').hidden=true;
  $('status').textContent=paused?'Paused':'Playing';
}
$('play').addEventListener('click',()=>{if(running&&paused)pause();else start();});
$('pause').addEventListener('click',pause);
$('restart').addEventListener('click',start);
document.querySelectorAll('[data-dir]').forEach(button=>button.addEventListener('click',()=>{wanted=button.dataset.dir;}));
document.addEventListener('keydown',event=>{
  const keys={arrowup:'up',w:'up',arrowdown:'down',s:'down',arrowleft:'left',a:'left',arrowright:'right',d:'right'};
  if(keys[event.key.toLowerCase()]){event.preventDefault();wanted=keys[event.key.toLowerCase()];}
  if(event.code==='Space'){event.preventDefault();pause();}
});
canvas.addEventListener('touchstart',event=>{touchStart={x:event.touches[0].clientX,y:event.touches[0].clientY};},{passive:true});
canvas.addEventListener('touchend',event=>{
  if(!touchStart)return;
  const dx=event.changedTouches[0].clientX-touchStart.x,dy=event.changedTouches[0].clientY-touchStart.y;
  if(Math.max(Math.abs(dx),Math.abs(dy))>18)wanted=Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up');
  touchStart=null;
},{passive:true});
makeLoopMaze();resetDots();resetPositions();updateStats();render(1);frameId=requestAnimationFrame(frame);
