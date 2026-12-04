const nav=document.querySelector("#nav"),menu=document.querySelector("#menu"),form=document.querySelector("#form"),status=document.querySelector("#status");
document.querySelector("#year").textContent=new Date().getFullYear();
menu?.addEventListener("click",()=>{const open=nav.classList.toggle("open");menu.setAttribute("aria-expanded",open)});
form?.addEventListener("submit",async e=>{e.preventDefault();status.textContent="Дархост фиристода мешавад...";try{const r=await fetch("/api/appointments",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(form)))});const d=await r.json();if(!r.ok)throw Error(d.error||"Хато");form.reset();status.textContent=d.message}catch(err){status.textContent=err.message;status.style.color="#a53e3e"}});
