import * as THREE from 'three';
import { RAINBOW, rainbowPhase } from './rainbow.js';

// hue: extra degrees (-180..180); saturation/contrast: 100 = original; brightness: -100..100
export const GUM_COLOR_PALETTE=[
  {name:'Classic Pink', hex:'#f08aa7', referenceHex:'#f08aa7', reference:0, hue:0, saturation:100, contrast:100, brightness:0},
  {name:'Lemon', hex:'#cdb65f', referenceHex:'#cdb65f', reference:1, hue:0, saturation:100, contrast:100, brightness:0},
  {name:'Mint', hex:'#7abe97', referenceHex:'#7abe97', reference:2, hue:0, saturation:100, contrast:100, brightness:0},
  {name:'Blueberry', hex:'#709dd8', referenceHex:'#709dd8', reference:3, hue:0, saturation:100, contrast:100, brightness:0},
  {name:'Grape', hex:'#c681dd', referenceHex:'#c681dd', reference:4, hue:0, saturation:100, contrast:100, brightness:0}
];

// true: normal colors cycle in order; false: normal colors are random.
export const GUM_SEQUENTIAL=true;

// Keep the original palette indices for shaders, refill art and spat gum.
// Rainbow is a separate probability roll on each new refill.
export const RAINBOW_INDEX=GUM_COLOR_PALETTE.length;
GUM_COLOR_PALETTE.push({name:'Rainbow',hex:'#f08aa7',referenceHex:'#f08aa7',reference:5,hue:0,saturation:140,contrast:100,brightness:9});
let currentIndex=0;
let lastNormalIndex=0;
export function isRainbowGum(){return currentIndex===RAINBOW_INDEX;}
let pendingIndex=null;

function randomIndex(exclude=lastNormalIndex){
  if(RAINBOW_INDEX<=1)return 0;
  const i=Math.floor(Math.random()*(RAINBOW_INDEX-1));
  return i>=exclude?i+1:i;
}
export function requestNewGumColor(){
  if(pendingIndex==null){
    const chance=Math.max(0,Math.min(1,Number(RAINBOW.chance)||0));
    pendingIndex=Math.random()<chance?RAINBOW_INDEX:GUM_SEQUENTIAL
      ? (lastNormalIndex+1)%RAINBOW_INDEX : randomIndex(lastNormalIndex);
  }
  return pendingIndex;
}
export function commitNewGumColor(){
  if(pendingIndex!=null){currentIndex=pendingIndex;pendingIndex=null;if(!isRainbowGum())lastNormalIndex=currentIndex;}
  return currentIndex;
}
export function cancelNewGumColor(){ pendingIndex=null; }
export function getCurrentGumColorIndex(){ return currentIndex; }
export function getRefillGumColorIndex(){ return pendingIndex==null?currentIndex:pendingIndex; }
export function setCurrentGumColorIndex(i){ if(Number.isInteger(i)&&i>=0&&i<GUM_COLOR_PALETTE.length){currentIndex=i;pendingIndex=null;if(!isRainbowGum())lastNormalIndex=i;} }
export function getCurrentGumColor(target=new THREE.Color()){ target.set(GUM_COLOR_PALETTE[currentIndex].hex); return target; }
export function getRefillGumColor(target=new THREE.Color()){ target.set(GUM_COLOR_PALETTE[pendingIndex==null?currentIndex:pendingIndex].hex); return target; }

// Hue offsets relative to the original pink. The original is exactly unchanged.
function hueOf(hex){
  const n=parseInt(hex.slice(1),16),r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255;
  const hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
  if(!d)return 0;
  return ((hi===r?(g-b)/d:hi===g?(b-r)/d+2:(r-g)/d+4)/6+1)%1;
}
const bounded=(v,fallback,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
export function getGumHue(index=currentIndex){
  if(index===RAINBOW_INDEX)return rainbowPhase();
  const p=GUM_COLOR_PALETTE[index]||GUM_COLOR_PALETTE[0];
  if(p.saturation===0)return -1;
  return ((hueOf(p.hex)-hueOf(p.referenceHex||GUM_COLOR_PALETTE[0].hex)+bounded(p.hue,0,-360,360)/360)%1+1)%1;
}
export function getRefillGumHue(){return getGumHue(getRefillGumColorIndex());}
export function getGumGrade(index=currentIndex,target=new THREE.Vector3()){
  const p=GUM_COLOR_PALETTE[index]||GUM_COLOR_PALETTE[0];
  return target.set(bounded(p.saturation,100,0,200)/100,bounded(p.contrast,100,0,200)/100,bounded(p.brightness,0,-100,100)/100);
}
export function getRefillGumGrade(target){return getGumGrade(getRefillGumColorIndex(),target);}

export function getGumReference(index=currentIndex){return (GUM_COLOR_PALETTE[index]||GUM_COLOR_PALETTE[0]).reference||0;}
export function getRefillGumReference(){return getGumReference(getRefillGumColorIndex());}
