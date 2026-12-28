import { escapeHtml } from "../lib/markdown";

// This ornament lives inside the lettering, so the mirror follows the title
// on both the landscape and portrait plates without moving the dialogue.
const mirrorSeal = `<svg class="mirror-seal" viewBox="0 0 620 246" fill="none" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="sen-gilt" x2=".18" y2="1">
      <stop stop-color="#fff1be"/><stop offset=".38" stop-color="#b37043"/>
      <stop offset=".65" stop-color="#f7d08e"/><stop offset="1" stop-color="#843c31"/>
    </linearGradient>
    <radialGradient id="sen-iris"><stop stop-color="#270515"/><stop offset=".64" stop-color="#ea3b3c"/><stop offset="1" stop-color="#6d1024"/></radialGradient>
    <g id="sen-briar" stroke-linecap="round" stroke-linejoin="round">
      <path class="briar-arc" pathLength="1" stroke="url(#sen-gilt)" stroke-width="1.5"
        d="M285 42C234 29 195 63 155 55S116 24 137 33C154 41 133 54 128 41M171 56C98 58 49 86 44 122S79 195 169 201"/>
      <path class="briar-arc" pathLength="1" stroke="currentColor" opacity=".72"
        d="M271 47C225 42 220 68 166 59C87 50 60 83 66 99C73 114 83 84 64 87C36 88 24 112 42 126C53 135 53 147 43 158S49 185 65 175S51 158 56 171M47 132Q57 175 122 190"/>
      <path stroke="currentColor" stroke-dasharray="1 6" stroke-width="2.1" d="M239 34Q186 49 148 48C87 46 13 86 29 141Q41 197 185 211"/>
      <path fill="url(#sen-gilt)" d="M217 48Q208 45 204 33Q204 44 198 53L212 50ZM159 56Q143 65 131 61Q142 58 145 52ZM99 66Q78 65 74 51Q76 62 83 69ZM58 138Q50 127 44 109Q42 132 24 144Q40 140 44 159Q44 140 58 138ZM109 190Q90 193 90 204Q84 192 77 175ZM169 201L186 199L194 202L181 204Z"/>
      <path d="M238 40Q258 36 268 22Q267 36 282 40M257 39L255 23L263 31M70 70L61 54L73 58M30 112L12 118L29 125M87 189L79 199" stroke="currentColor"/>
      <path fill="#bd2639" stroke="#fac38c" d="M44 108L50 130L44 142L38 130ZM124 52L128 44L133 51L130 58Z"/>
    </g>
  </defs>
  <g class="mirror-briars"><use href="#sen-briar"/><use href="#sen-briar" transform="translate(620 0) scale(-1 1)"/></g>
  <path class="mirror-lid" d="M269 41Q310 59 351 41M280 45L274 52M293 48L289 57M310 50V61M327 48L331 57M340 45L346 52" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  <g class="mirror-gaze" stroke="currentColor" stroke-linejoin="round">
    <path d="M284 41L272 28L292 34L285 14L304 30L310 4L316 30L335 14L328 34L348 28L336 41M284 43L296 60L300 54L310 69L320 54L324 60L336 43"/>
    <path d="M269 41C291 41 294 24 310 24S329 41 351 41C329 42 326 57 310 57S290 43 269 41Z" fill="#1a0612" stroke-width="2"/>
    <path d="M281 41Q310 17 339 41Q310 64 281 41Z" fill="#fae4b9"/>
    <circle cx="310" cy="41" r="12.8" fill="url(#sen-iris)" stroke="#390816" stroke-width="1.6"/>
    <path d="M310 30Q304 39 310 52Q316 39 310 30Z" fill="#12040c" stroke="none"/>
    <circle cx="305" cy="36" r="2.3" fill="#fff" stroke="none"/>
  </g>
</svg>`;

// The lettering has two independently registered plates. The server still emits
// the configured title, dialogue and first picture for clients without scripts.
export function renderStorybook(title: string, subtitle: string, firstSlide: string): string {
  return `<section id="scene" tabindex="0" aria-label="茶会插画" aria-roledescription="轮播图" data-phase="0" data-side="left">
 <div class="stage" aria-hidden="true"><noscript>${firstSlide}</noscript><div class="landscape"></div><div class="landscape"></div><div class="shadow-state guest"></div><div class="shadow-state host"></div>
  <div class="rift"></div><div class="rift reverse"></div><div class="toning"></div><div class="wash"></div></div>
 <div class="echoes" aria-hidden="true"><span id="echo1"></span><span id="echo2"></span><span id="echo3"></span><span id="echo4"></span></div>
 <div class="hero-center">
  <h1 id="hero-title" aria-label="${escapeHtml(title)}"><span class="tea-crest" aria-hidden="true">
 <svg viewBox="0 0 340 84" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
   <linearGradient id="tea-rim" x2=".3" y2="1"><stop stop-color="#fffcd5"/><stop offset=".43" stop-color="#ffd895"/><stop offset="1" stop-color="#df9b58"/></linearGradient>
   <linearGradient id="tea-china" x1=".15" x2=".85" y2="1"><stop stop-color="#fff"/><stop offset=".5" stop-color="#fff9f0"/><stop offset="1" stop-color="#efcadc"/></linearGradient>
   <path id="tea-star" d="M0-9C1-2 2-1 7 0 2 1 1 2 0 9-1 2-2 1-7 0-2-1-1-2 0-9Z"/>
   <g id="tea-swash" stroke="#fff6d9" stroke-linecap="round" stroke-width="1.7">
    <path d="M132 62C104 79 74 30 52 46S78 71 89 45C97 24 111 46 95 50M50 48Q37 58 21 52"/>
    <path d="M122 66C104 69 82 54 75 39M91 65Q84 67 75 64" stroke-width="1.1"/>
    <path d="M109 54C94 45 109 40 109 48 113 39 124 47 109 54Z" fill="#ffc8cd" stroke-width="1.1"/>
    <circle cx="16" cy="50" r="1.95" fill="#fff9d9"/><circle cx="119" cy="38" r="1.1" fill="#ffce8b"/>
    <use href="#tea-star" x="36" y="42" fill="#fff3bf" class="tea-flicker" stroke-width="1"/>
   </g>
  </defs>
  <use href="#tea-swash"/><use href="#tea-swash" transform="translate(340) scale(-1 1)"/>
  <g class="tea-steam" stroke-linecap="round" stroke="#fff9ee" stroke-width="2.4">
   <path d="M163 34C164 26 153 25 161 14"/><path d="M171 30C165 20 181 18 172 5"/><path d="M179 34C175 28 188 25 183 17"/>
  </g>
  <g stroke-linecap="round" stroke-linejoin="round">
   <path d="M187 43C215 31 204 60 186 59" stroke="#fff5dd" stroke-width="5.4"/><path d="M187 43C215 31 204 60 186 59" stroke="url(#tea-rim)" stroke-width="2"/>
   <path d="M137 67Q170 64 203 67C195 78 148 78 137 67Z" fill="url(#tea-china)" stroke="#fff" stroke-width="2.4"/>
   <path d="M139 68Q170 76 201 68" stroke="url(#tea-rim)" stroke-width="2"/>
   <path d="M146 39C146 54 153 65 161 66V68H179V66C188 63 193 51 194 39Z" fill="url(#tea-china)" stroke="#fffbeb" stroke-width="2.1"/>
   <ellipse cx="170" cy="39" rx="24" ry="4.1" stroke="#fffee9" stroke-width="2.5" fill="url(#tea-rim)"/>
   <ellipse cx="170" cy="39.7" rx="19.5" ry="2.1" fill="#bd6545"/>
   <path d="M149 46Q170 52 191 46M160 65H180" stroke="url(#tea-rim)" stroke-width="1.6"/>
   <path d="M170 62C153 50 169 48 170 55 172 48 186 52 170 62Z" fill="#dd6883"/>
   <use href="#tea-star" x="146" y="30" fill="#fff" class="tea-flicker"/><circle cx="192" cy="14" r="1.8" fill="#fffdcb"/>
  </g>
 </svg>
</span>
<span class="tea-glints" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span><span class="wordmark" aria-hidden="true">${mirrorSeal}<img class="proper" src="/assets/sen-title0.webp" alt=""><img class="stain" src="/assets/sen-title0.webp" alt=""><img class="plainlogo" src="/assets/sen-title0.webp" alt=""><img class="otherlogo" src="/assets/sen-title1.webp" alt=""><span class="lostname" id="lostname"></span></span><span class="english" aria-hidden="true">${escapeHtml(title)}</span></h1>
  <img class="flourish" src="/assets/sen-orn.webp" width="854" height="107" alt="" aria-hidden="true">
  <div class="script-box">
   <button class="storyline" data-act="speak" data-dialogue type="button" aria-label="听下一句" title="下一句"><span class="sugar-heart" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21C7 17 1 13 1 7.6 1 1.4 9 0 12 6 15 0 23 1.4 23 7.6 23 13 17 17 12 21Z"/></svg></span><span class="mini-face" aria-hidden="true"><img class="normal" src="/assets/sen-face0.png" alt=""><img class="shadow" src="/assets/sen-face1.png" alt=""></span><span class="story-copy"><span class="story-speaker" id="who" data-speaker aria-hidden="true">爱丽丝</span><span id="words" data-line aria-hidden="true">${escapeHtml(subtitle)}</span></span><span class="nextword" aria-hidden="true"><svg aria-hidden="true" focusable="false" class="lucide lucide-chevron-right" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="m9 18 6-6-6-6" /> </svg></span></button>
   <p id="voice" role="status" class="book-sr" aria-atomic="true"></p>
  </div>
 </div>
 <div class="controls book-controls">
  <div class="paging">
   <button data-act="prev" data-prev aria-label="上一张" title="上一张"><svg aria-hidden="true" focusable="false" class="lucide lucide-chevron-left" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="m15 18-6-6 6-6" /> </svg></button>
   <div class="book-sr" data-slide-position></div><div class="numbers" aria-hidden="true"><b id="number">01</b><span class="line"><span></span></span><span id="total">03</span></div>
   <button data-act="next" data-next aria-label="下一张" title="下一张"><svg aria-hidden="true" focusable="false" class="lucide lucide-chevron-right" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="m9 18 6-6-6-6" /> </svg></button>
   <button data-act="auto" data-pause aria-label="暂停轮播" title="暂停轮播"><span data-action="pause"><svg aria-hidden="true" focusable="false" class="lucide lucide-pause" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <rect x="14" y="3" width="5" height="18" rx="1" /> <rect x="5" y="3" width="5" height="18" rx="1" /> </svg></span><span hidden data-action="play"><svg aria-hidden="true" focusable="false" class="lucide lucide-play" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z" /> </svg></span></button>
  </div>
  <span id="scene-title">林中茶会</span>
  <div class="mirror-tools">
   <button data-act="replay" title="重看镜中演出" aria-label="重看镜中演出" hidden><svg aria-hidden="true" focusable="false" class="lucide lucide-rotate-ccw" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /> <path d="M3 3v5h5" /> </svg></button>
   <button id="mirror" data-mirror data-act="mirror" aria-pressed="false" title="窥视镜中"><span class="sen" data-sen>SEN <b id="value">100</b></span><span class="mirror-action"><span class="eye"><svg aria-hidden="true" focusable="false" class="lucide lucide-eye" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" > <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /> <circle cx="12" cy="12" r="3" /> </svg></span><span id="mirror-label" data-mirror-label>窥视镜中</span></span></button>
  </div>
 </div>
 <div class="hero-waves" aria-hidden="true"><svg viewBox="0 0 1440 70" preserveAspectRatio="none">
        <path d="M0,36 C240,76 480,0 720,34 C960,68 1200,12 1440,38 L1440,70 L0,70 Z"></path>
      </svg></div>
</section>`;
}
