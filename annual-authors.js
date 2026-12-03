const links=[...document.querySelectorAll('.annual-toc nav a')];
const sections=links.map(a=>document.querySelector(a.hash));
function updateAnnualDirectory(){let active=0;sections.forEach((section,i)=>{if(section&&section.getBoundingClientRect().top<innerHeight*.4)active=i});links.forEach((a,i)=>{if(i===active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')})}
addEventListener('scroll',updateAnnualDirectory,{passive:true});updateAnnualDirectory();
