// Static artwork only. Custom subcategories inherit the department symbol.
const artwork={
 all:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 paste:'M3 3h12l-2 14H5L3 3Zm1 3h10M6 17v4h6v-4M5 14q3-4 8-4M19 21V4h3m-3 2h3m-3 2h3m-3 2h3',
 rinse:'M8 2h8v4H8zM9 6v2l-3 3v9q0 2 2 2h8q2 0 2-2v-9l-3-3V6M6 12h12M6 19h12M10 15.5h4m-2-2v4',
 white:'M12 6C3 1 2 8 5 13c1 2 1 8 4 8 2 0 1-7 3-7s1 7 3 7c3 0 3-6 4-8l.6-2M12 6l2 1M18 1l1.2 3.8L23 6l-3.8 1.2L18 11l-1.2-3.8L13 6l3.8-1.2Z',
 gumcare:'M3 10Q12 1 21 10v4q-9 9-18 0zM3 11q9 5 18 0M7 9v3m5-4v5m5-4v3M9 19q3 2 6 0',
 denture:'M3 6q9-5 18 0v5q-9 5-18 0ZM3 8q9 5 18 0M7 10v3m5-2v3m5-4v3M3 15q9 6 18 0v3q-9 6-18 0Z',
 oralcare:'M6 8V4h5v4m-5-2H3M5 8h7l1 3v10H4V11zM4 13h9M4 18h9M18 21V7q0-3 3-3v8h-3M18 7h3m-3 2h3',
 skincare:'M5 11h14a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2ZM3 15h18M6 11c-1-5 6-2 8-8 1 4 5 3 4 8',
 haircare:'M3 6a3 3 0 013-3h12a3 3 0 013 3v5H3zm2 5v9m3-9v7m3-7v9m3-9v7m3-7v9m3-9v7',
 bodycare:'M7 8h10l2 3v10H5V11zM9 8V5h6v3M12 5V2h7l2 2M12 12q-5 6 0 6t0-6Z',
 personal:'M3 14l2 6h14l2-6zM7 14a3 3 0 115-3 3 3 0 015 3M14 5a2 2 0 104 0 2 2 0 10-4 0M6 4h.1',
 makeup:'M3 12h8v10H3zM4 12V6l6-4v10m-7 3h8M15 8h6v14h-6z',
 lipcare:'M2 12q7-9 10-5 3-4 10 5-10 13-20 0ZM2 12q7 1 10-1 3 2 10 1',
 nailcare:'M9 2h6v8H9zM7 10h10l2 11H5zM10 13l-1 5',
 shaving:'M4 3h16v6H4zM5 6h14M9 9l1 12h4l1-12',
 medical:'M3 12h4l3-7 4 14 3-7h4M5 8V4h14v4M5 16v4h14v-4',
 sanitize:'M4 9h12v12H4zM7 9V6h6v3M10 6V3h9M10 12v6m-3-3h6M20 6q-4 5 0 5t0-5',
 wellness:'M3 8h18l-3 13H6ZM4 12h16M7 5q-2-1 0-3m5 3q-2-1 0-3m5 3q-2-1 0-3',
 woundcare:'M3 15 15 3a4.24 4.24 0 016 6L9 21a4.24 4.24 0 01-6-6ZM7 11l6 6m-2-10 6 6M6 17h.1m11-11h.1',
 healthysnacks:'M4 8l1-5h14l1 5-2 8 2 5H4l2-5ZM5 7h14M6 17h12M9 14q0-5 6-5 0 6-6 5',
 drinks:'M5 7h14l-2 15H7ZM12 7l2-5h5M6 11q3-2 6 0t6 0',
 sports:'M2 10v4m20-4v4M4 7h4v10H4zM16 7h4v10h-4zM8 11h8m-8 2h8',
 supplements:'M4 10l6-6a4.24 4.24 0 016 6l-6 6a4.24 4.24 0 01-6-6ZM7 7l6 6M14 18a4 4 0 108 0 4 4 0 10-8 0m1-3 6 6',
 hygiene:'M12 2Q5 11 5 15a7 7 0 0014 0Q19 11 12 2ZM8 15q0 3 3 4M19 3v5m-2.5-2.5h5',
 protection:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5ZM8 11l3 3 5-6',
 gel:'M4 3h12l-2 14H6ZM7 17v4h6v-4M5 6h10M20 10q-5 7 0 7t0-7',
 sexualcare:'M12 21 4 13C-2 5 7 0 12 7c5-7 14-2 8 6Z',
 baby:'M3 12a9 9 0 1018 0 9 9 0 10-18 0M9 12h.2m5.6 0h.2M9 16q3 3 6 0M12 3q5 5 0 5',
 pestcontrol:'M7 10h10v6a5 5 0 01-10 0ZM9 10V8a3 3 0 016 0v2M9 5 7 3m8 2 2-2M7 12 3 9m4 6H3m5 3-4 3m13-9 4-3m-4 6h4m-5 3 4 3M12 11v9',
 other:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5m-9 5v10'
}
export function categoryIcon(key,fallback){
 const path=Object.hasOwn(artwork,key)?artwork[key]:fallback
 return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`
}
