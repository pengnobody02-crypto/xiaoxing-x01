const paths={
 study:'M2 9 12 4 22 9 12 14 2 9ZM6 11v6q6 5 12 0v-6M22 9v7',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6',
 sound:'M3 9h4l5-4v14l-5-4H3ZM16 8q4 4 0 8M19 5q7 7 0 14',
 chat:'M7 4h10a5 5 0 0 1 5 5v5a5 5 0 0 1-5 5h-6l-6 3v-3a5 5 0 0 1-3-5V9a5 5 0 0 1 5-5ZM7 11.5h.1M12 11.5h.1M17 11.5h.1',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l4 2',
 plus:'M5 12h14M12 5v14',send:'M12 20V4M5 11l7-7 7 7',
 copy:'M9 9h11v12H9zM15 5V3H4v13h2',trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7M14 10v7',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 code:'M7 7l-5 5 5 5M17 7l5 5-5 5M14 4l-4 16',
 camera:'M4 6h3l2-3h6l2 3h3q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V8q0-2 2-2ZM8 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0',
 logo:'M12 1C13 8 16 11 23 12C16 13 13 16 12 23C11 16 8 13 1 12C8 11 11 8 12 1Z',
 cube:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10',
 desk:'M4 3h16q2 0 2 2v11q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM12 18v3M8 21h8M9 9v3M15 9v3',
 face:'M7 4h10q5 0 5 5v6q0 5-5 5H7q-5 0-5-5V9q0-5 5-5ZM8 10v4M16 10v4',
 sliders:'M3 7h4M11 7h10M3 17h10M17 17h4M7 7a2 2 0 1 1 4 0a2 2 0 1 1-4 0M13 17a2 2 0 1 1 4 0a2 2 0 1 1-4 0',
 full:'M3 9V4h5M16 4h5v5M21 15v5h-5M8 20H3v-5',minus:'M5 12H19',close:'M5 5l14 14M19 5 5 19',
 bolt:'M14 2 4 14h7l-1 8L20 10h-7Z',smile:'M2 12a10 10 0 1 1 20 0a10 10 0 1 1-20 0M8 14q4 6 8 0M9 9v1M15 9v1',
 heart:'M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12Z',
 hand:'M7 14 4 7a1.4 1.4 0 0 1 2.6-1L9 11l-3-7a1.4 1.4 0 0 1 2.6-1l3.2 7-2.3-6a1.4 1.4 0 0 1 2.6-1l3.3 7-1.1-3a1.4 1.4 0 0 1 2.6-1l2.6 6c3.6 8.7-7.9 13.5-13.2 7L2 14a1.5 1.5 0 0 1 2-2l3 2ZM18 2q3 1 4 5',
 reset:'M3 4v6h6M3.3 10a9 9 0 1 1 1 7',help:'M2 12a10 10 0 1 1 20 0a10 10 0 1 1-20 0M9 9a3 3 0 1 1 4.4 2.7Q12 12.5 12 14M12 17h.01',
 pin:'M6 3h12M8 3v6l-4 5h16l-4-5V3M12 14v8',back:'M11 5l-7 7 7 7M4 12h16'
}
const expressions={
 auto:'M12 3Q13 11 21 12Q13 13 12 21Q11 13 3 12Q11 11 12 3ZM21 1v6M18 4h6',
 curious:'M3 11a3 4 0 1 0 6 0a3 4 0 1 0-6 0M15 11a3 4 0 1 0 6 0a3 4 0 1 0-6 0M10 16q2 3 4 0',
 happy:'M2 12q3-8 7 0M15 12q3-8 7 0M9 15q3 6 6 0',
 love:'M6 15C-4 8 4 4 6 8 9 4 16 8 6 15ZM18 15C8 8 16 4 18 8 21 4 28 8 18 15ZM10 17q2 3 4 0',
 thinking:'M3 11h6M15 10q4 5 7 0M8 16h4M18 6h3',
 wow:'M3 10a3 4 0 1 0 6 0a3 4 0 1 0-6 0M15 10a3 4 0 1 0 6 0a3 4 0 1 0-6 0M10 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
 sad:'M2 11 8 8M16 8l6 3M9 18q3-5 6 0M4 14v2M20 14v2',
 angry:'M2 8l7 4Q3 15 2 8ZM22 8l-7 4q6 3 7-4ZM10 17h4',
 sleep:'M2 12q3 5 7 0M15 12q3 5 7 0M11 18h2M17 3h5l-5 5h5'}
export function icon(name,size=18){
  const path=paths[name]||expressions[name]||''
  return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" aria-hidden="true" fill="'+(name==='logo'?'currentColor':'none')+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+path+'"/></svg>'
}
