import asyncio,sys
from playwright.async_api import async_playwright
logo=open('assets/logo.svg').read()
def orn(c1,c2,c3,lab,lc):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 300"><defs><radialGradient id="g" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="{c1}"/><stop offset=".35" stop-color="{c2}"/><stop offset="1" stop-color="{c3}"/></radialGradient></defs>
<line x1="100" y1="0" x2="100" y2="60" stroke="#cfe3da" stroke-width="3"/><rect x="82" y="56" width="36" height="20" rx="4" fill="#f5c24b"/><rect x="82" y="64" width="36" height="4" fill="#c8932a"/>
<circle cx="100" cy="160" r="88" fill="url(#g)"/><circle cx="100" cy="160" r="46" fill="none" stroke="#fff" stroke-width="7" opacity=".92"/><path d="M100 100v32M100 188v32M40 160h32M128 160h32" stroke="#fff" stroke-width="7" stroke-linecap="round"/>
<ellipse cx="66" cy="118" rx="20" ry="11" fill="#fff" opacity=".45" transform="rotate(-30 66 118)"/>
<text x="100" y="290" text-anchor="middle" font-family="Montserrat" font-weight="900" font-size="34" fill="{lc}">{lab}</text></svg>'''
items={'logo':(logo,700,700),'ct':(orn('#bcd6ff','#4d8df0','#173c80','CT','#8fb6ff'),400,600),'t':(orn('#ffd7a8','#f08a2c','#8a3b07','T','#ffb877'),400,600)}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        pg=await b.new_page()
        for k,(svg,w,h) in items.items():
            await pg.set_viewport_size({'width':w,'height':h})
            await pg.set_content(f'<html><body style="margin:0;background:transparent">{svg.replace("<svg ","<svg width=\"%d\" height=\"%d\" ",1)%(w,h)}</body></html>')
            await pg.screenshot(path=f'assets/{k}.png',omit_background=True)
        await b.close()
asyncio.run(main())
