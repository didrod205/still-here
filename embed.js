/* Still Here widget. <script src="https://didrod205.github.io/still-here/embed.js" data-animal="a009" async></script> */
(() => {
  const me = document.currentScript, base = new URL('.', me.src).href, id = me.dataset.animal, box = document.createElement('div'); me.after(box);
  const root = box.attachShadow({ mode: 'open' }), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  fetch(base + 'data/animals.json').then(r => r.json()).then(d => {
    const i = d.animals.findIndex(a => a.id === id), a = d.animals[i]; if (!a) return;
    const here = !a.passes || i % 2 === 0, last = here ? `<img src="${base}photos/${a.photos[3]}" alt="${esc(a.name)} this week" class="${a.passes ? 'ok' : ''}">` : '<i></i>';
    root.innerHTML = `<style>:host{all:initial}section{font:400 15px/1.45 system-ui,sans-serif;color:#17181a;border:1.5px solid #17181a;border-radius:10px;padding:16px;max-width:420px;box-sizing:border-box;background:#fff}h2{font-size:18px;margin:0 0 10px;line-height:1.25}div{display:grid;grid-template-columns:repeat(4,1fr);gap:3px}img,i{width:100%;aspect-ratio:1;object-fit:cover;display:block;box-sizing:border-box}i{border:1.5px dashed #a9aeb4}.ok{box-shadow:0 0 0 3px #0d7a45}p{margin:12px 0}a{display:block;text-align:center;background:#17181a;color:#fff;text-decoration:none;font-weight:600;padding:12px;border-radius:8px}small{color:#5b6066;display:block;margin-top:10px;font-size:13px}</style>
    <section><h2>${esc(a.name)}, week by week</h2><div>${a.photos.slice(0, 3).map((p, k) => `<img src="${base}photos/${p}" alt="${esc(a.name)}, week ${k + 1}">`).join('')}${last}</div><p>${!here ? 'This week\'s photo is still expected.' : a.passes ? 'This week\'s photo is confirmed and the bowl went out.' : 'A person is looking at this week\'s photo.'}</p><a href="${base}#/donor/${a.id}" target="_blank" rel="noopener">Pledge a weekly bowl for ${esc(a.name)}</a><small>Demo with simulated payments. Photos: PetFinder.my.</small></section>`;
  }).catch(() => box.remove());
})();
