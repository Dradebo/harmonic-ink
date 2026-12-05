// SPDX-License-Identifier: AGPL-3.0-or-later
// The licence offer shown in the app. The AGPL asks that people using it can get the source:
// set SOURCE_URL to the public repository before letting anyone else use a deployed copy.
(function(){
const SOURCE_URL='https://github.com/Dradebo/harmonic-ink';
const link=(href,text)=>{const a=document.createElement('a');a.href=href;a.textContent=text;a.target='_blank';a.rel='noopener';return a};
for(const selector of ['.statusbar','#drawer .licence','.take-bar']){
  const host=document.querySelector(selector);
  if(!host)continue;
  const notice=document.createElement('span');notice.className='about';
  notice.append('© 2026 Atibuni Sean Hillary · ');
  if(SOURCE_URL)notice.append(link(SOURCE_URL,'Source code'),' · ');
  notice.append(link('LICENSE.txt','AGPL-3.0, no warranty'));
  host.append(notice);
}
})();
