/* Local profile access. This is not a remote authentication service.
   The host controls site access; this only separates practice profiles on one browser. */
'use strict';
const ProfileStore = (() => {
  const KEY = 'speakbloom-local-profiles-v2', SESSION = 'speakbloom-local-session-v2';
  const toHex = bytes => Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
  const fromHex = hex => Uint8Array.from(hex.match(/.{2}/g) || [], x => parseInt(x, 16));
  const all = () => {try {return JSON.parse(localStorage.getItem(KEY) || '{}')} catch {return {}}};
  const normalize = x => String(x).trim().toLowerCase();
  const equal = (a,b) => {if (a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0};
  async function derive(password, salt) {
    if(!window.crypto?.subtle) throw new Error('Secure sign-in requires HTTPS or localhost. Start the local launcher or open the deployed site.');
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    return toHex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:fromHex(salt),iterations:210000},key,256));
  }
  function validName(name){return /^[a-zA-Z0-9_.-]{3,30}$/.test(name)}
  async function register(username,display,password) {
    const id=normalize(username);
    if(id==='guest')throw new Error('Choose a username other than guest.');
    if(!validName(id))throw new Error('Choose a username with 3–30 letters, numbers, dots, dashes or underscores.');
    if(!display.trim()||display.trim().length>40)throw new Error('Enter a display name up to 40 characters.');
    if(password.length<8||password.length>128)throw new Error('Use a passphrase with 8–128 characters. Do not reuse a password from another app.');
    if(Object.hasOwn(all(),id))throw new Error('That username already exists on this browser.');
    const salt=toHex(crypto.getRandomValues(new Uint8Array(16)));
    const hash=await derive(password,salt);
    // Recheck to avoid overwriting a profile created in another tab.
    const profiles=all();if(Object.hasOwn(profiles,id))throw new Error('That username already exists on this browser.');
    const profile={id,name:display.trim(),salt,hash};
    Object.defineProperty(profiles,id,{value:profile,enumerable:true,writable:true,configurable:true});
    localStorage.setItem(KEY,JSON.stringify(profiles));
    return {id,name:profile.name};
  }
  async function login(username,password) {
    const id=normalize(username), profiles=all();
    if(!Object.hasOwn(profiles,id)) throw new Error('Username or passphrase is incorrect on this browser.');
    const profile=profiles[id], hash=await derive(password,profile.salt);
    if(!equal(hash,profile.hash))throw new Error('Username or passphrase is incorrect on this browser.');
    return {id,name:profile.name};
  }
  function session() {
    try{let s=JSON.parse(sessionStorage.getItem(SESSION)||'null');
      if(s?.id==='guest')return s;
      if(s?.id&&Object.hasOwn(all(),s.id))return {id:s.id,name:all()[s.id].name};
    } catch {} return null;
  }
  function signin(profile){try{sessionStorage.setItem(SESSION,JSON.stringify(profile))}catch{}return profile}
  function signout(){try{sessionStorage.removeItem(SESSION)}catch{}}
  function progressKey(profile){return !profile||profile.id==='guest'?'speakbloom-v1':'speakbloom-v2-progress:'+profile.id}
  return {register,login,session,signin,signout,progressKey};
})();
