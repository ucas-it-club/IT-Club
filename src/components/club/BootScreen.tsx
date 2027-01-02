import bracketLeft from "@/assets/logo/bracket-left.webp";
import bracketRight from "@/assets/logo/bracket-right.webp";
import dotTop from "@/assets/logo/dot-top.webp";
import dotBottom from "@/assets/logo/dot-bottom.webp";

declare global {
  interface Window {
    __bootDone?: () => void;
    __bootWaitHero?: boolean;
  }
}

const script = `(function(){
var d=document.documentElement;
if(location.pathname==='/ask'||location.pathname==='/ask/'){d.classList.add('boot-seen');return}
try{if(sessionStorage.getItem('ucas-boot')){d.classList.add('boot-seen');return}}catch(e){}
var p=location.pathname;if(p==='/'||p==='/en'||p==='/en/'){d.classList.add('hero-opening');window.__bootWaitHero=true}
var ring=document.getElementById('boot-ring'),shown=0,app=false,loaded=false,fonts=false,forced=false,left=false,began=performance.now();
function leave(){if(left)return;left=true;d.classList.add('booted');try{sessionStorage.setItem('ucas-boot','1')}catch(e){}}
function images(){
var list=document.images,total=0,ready=0;
for(var i=0;i<list.length;i++){var img=list[i];if(img.loading==='lazy')continue;total++;if(img.complete)ready++}
return total?ready/total:1}
function real(){
var parsed=document.readyState!=='loading';
if(forced||(parsed&&(app||!window.__bootWaitHero)))return 100;
return (parsed?15:0)+(parsed?30*images():0)+(loaded&&fonts?20:0)+(app?35:0)}
function load(){loaded=true;if(document.fonts&&document.fonts.ready)document.fonts.ready.then(function(){fonts=true});else fonts=true}
if(document.readyState==='complete')load();else window.addEventListener('load',load);
function tick(){
var target=real();
shown+=(target-shown)*0.15;
if(ring)ring.style.strokeDashoffset=100-shown;
if(target>=100&&shown>99.4){if(ring)ring.style.strokeDashoffset=0;setTimeout(leave,Math.max(220,began+1400-performance.now()));return}
requestAnimationFrame(tick)}
window.__bootDone=function(){app=true};
setTimeout(function(){forced=true},8000);
requestAnimationFrame(tick);
})();`;

const pieces = [
  ["left", bracketLeft, { left: "12.24%", top: "5.99%", width: "39.32%" }],
  ["right", bracketRight, { left: "49.48%", top: "30.47%", width: "38.54%" }],
  ["dot-top", dotTop, { left: "66.15%", top: "21.35%", width: "17.45%" }],
  ["dot-bottom", dotBottom, { left: "15.89%", top: "65.36%", width: "17.19%" }],
] as const;

export function BootScreen() {
  return (
    <>
      <div id="boot" className="boot" aria-hidden="true">
        <div className="boot-stage" dir="ltr">
          <div className="boot-logo">
            <svg className="boot-ring" viewBox="0 0 100 100" aria-hidden="true">
              <rect
                id="boot-ring"
                suppressHydrationWarning
                x="-12.5"
                y="-12.5"
                width="125"
                height="125"
                rx="14"
                pathLength={100}
                transform="rotate(45 50 50)"
              />
            </svg>
            {pieces.map(([name, src, position]) => (
              <img
                key={name}
                src={src}
                alt=""
                className={`boot-piece boot-piece-${name}`}
                style={position}
                decoding="async"
              />
            ))}
          </div>
        </div>
      </div>
      <script dangerouslySetInnerHTML={{ __html: script }} />
      <noscript>
        <style>{"#boot{display:none}"}</style>
      </noscript>
    </>
  );
}
