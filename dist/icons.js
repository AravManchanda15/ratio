const paths={
  watch:'M8 5l1-3h6l1 3M8 19l1 3h6l1-3M9 5h6q4 0 4 4v6q0 4-4 4H9q-4 0-4-4V9q0-4 4-4ZM8 12h2l2-3 2 6 2-3',
  swap:'M3 8h17l-4-4M21 16H4l4 4',
  drive:'M3 18C2 8 8 2 18 3Q21 3 21 6C22 16 16 22 6 21Q3 21 3 18ZM8 16l8-8m-7 4 3 3m0-6 3 3M4 14l6 6M14 4l6 6',
  diary:'M5 4h13a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1H6a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1ZM9 4v16m4-11h3m-3 4h3',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
  trends:'M4 20v-6m5 6V9m6 11v-8m5 8V4',
  check:'M4 7a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4ZM8 8h8m-8 5h.2m3.8 0h.2m3.8 0h.2M8 17h.2m3.8 0h.2m3.8 0h.2',
  add:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M18 6 6 18',next:'m9 6 6 6-6 6',back:'m15 6-6 6 6 6',
  calendar:'M4 7q0-2 2-2h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2ZM4 10h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2',
  settings:'M3 7h8m4 0h6M3 17h3m4 0h11M15 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0ZM11 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  save:'M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4Z',
  bolt:'M14 2 4 14h7l-1 8 10-12h-7Z',
  manual:'M4 16 16.5 3.5q1.5-1.5 3 0l1 1q1.5 1.5 0 3L8 20l-5 1Zm10-10 4 4',
  Breakfast:'M2 17h20M5 21h14m-13-4a6 6 0 0 1 12 0M12 7V4M6 9 4 7m14 2 2-2M1 13h2m18 0h2',
  Lunch:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  Dinner:'M20.5 14a8.8 8.8 0 1 1-10.8-11A8.3 8.3 0 0 0 20.5 14ZM18 2v6m-3-3h6',
  Snacks:'M12 8C3 3 1 12 6 19q2 3 6 1 4 2 6-1C23 12 21 3 12 8Zm0 0q0-4-3-5m4 2q1-3 5-3-1 3-5 3',
  target:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Zm-5 0a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-5 0h.1',
  data:'M12 3v12m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.3',
  color:'M12 3a9 9 0 0 0 0 18q2 0 1-3-1-3 3-3c9 0 5-12-4-12ZM7 13h.2M9 9h.2M13 7h.2m4 3h.2',
  ok:'M4 12l5 5 11-11',trash:'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7',
  copy:'M9 9h11v12H9ZM5 16H3V3h11v2',
  meal:'M3 14h18M4 14a8 8 0 0 1 16 0M12 6V4M2 18h20',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v5l4 2'
}
function icon(k,size=21){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
}
function tool(k,label,action,c=''){
  return '<button type="button" class="tool '+c+'" aria-label="'+esc(label)+'" onclick="'+action+'">'+icon(k)+'</button>'
}
