"""Prueba de récord, sugerencia de progresión y resumen semanal con datos reales.
Uso: python tests/features.py copia.json [carpeta_capturas]"""
import base64, functools, http.server, json, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
DATA, SHOTS = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{server.server_port}/'
errors = []
def ok(c, w):
    if not c: raise AssertionError(w)
    print('OK ', w)
def shot(page, n):
    if SHOTS: page.wait_for_timeout(500); page.screenshot(path=str(SHOTS / f'{n}.png'))

with sync_playwright() as p, tempfile.TemporaryDirectory() as profile:
    ctx = p.chromium.launch_persistent_context(profile, viewport={'width': 390, 'height': 844}, device_scale_factor=2,
        has_touch=True, is_mobile=True, locale='es-ES', accept_downloads=True)
    page = ctx.pages[0]
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.goto(URL); page.wait_for_selector('h1')
    page.goto(URL + '#/datos')
    page.set_input_files('input[type=file]', str(DATA)); page.click('[data-ok]')
    page.wait_for_selector('.toast:has-text("nuevos")'); ok(True, 'importa tus datos reales')

    # Sugerencia en un ejercicio con historial
    page.goto(URL + '#/ejercicios'); page.fill('input[type=search]', 'Press Banca Plano Multipower')
    page.click('a.ex'); page.wait_for_selector('.sets')
    ok(page.locator('.suggest').count() == 1, 'hay sugerencia de progresión'); print('   ', page.inner_text('.suggest').replace('\n', ' | '))
    ok(page.locator('.tro').count() == 1, 'trofeo junto a la mejor marca')
    shot(page, 'a-sugerencia')
    page.click('[data-use]'); page.wait_for_selector('[data-pending][data-touched]'); ok(True, 'Usar rellena las filas')

    # Récord: una serie por encima del máximo histórico
    best = page.locator('.last dl dd').first.inner_text(); print('    mejor marca:', best)
    row = page.locator('[data-pending]').first
    row.locator('[name=weight]').fill('200'); row.locator('[name=reps]').fill('3'); row.locator('[data-save]').click()
    page.wait_for_selector('.pr-burst'); ok(True, 'sale la animación de récord'); shot(page, 'b-record')
    ok(page.locator('.set .n.pr').count() >= 1, 'la serie récord queda marcada con trofeo')
    page.wait_for_selector('.pr-burst', state='detached', timeout=5000); ok(True, 'el aviso se quita solo')

    # Ajustar progresión
    page.click('.more'); page.click('[data-prog]')
    page.fill('dialog [name=repMin]', '5'); page.fill('dialog [name=repMax]', '8'); page.fill('dialog [name=step]', '1,25')
    page.click('dialog .btn.primary'); page.wait_for_selector('.toast:has-text("Progresión guardada")'); ok(True, 'guarda el ajuste de progresión')
    page.click('.more'); page.click('[data-prog]')
    page.fill('dialog [name=repMin]', '9'); page.fill('dialog [name=repMax]', '8'); page.click('dialog .btn.primary')
    ok('mínimo' in page.inner_text('dialog .error'), 'rechaza un rango al revés'); page.click('dialog [data-close]')

    # Resumen semanal sobre una semana con datos reales
    page.goto(URL + '#/progreso'); page.click('[data-tab=volume]')
    for _ in range(3):
        if page.locator('.big-num b').inner_text() != '0': break
        page.click('[data-step="-1"]')
    page.click('[data-story]'); page.wait_for_selector('.story-img'); ok(True, 'se genera la imagen del resumen')
    page.wait_for_function('() => document.querySelector(".story-img").naturalWidth === 1080')
    ok(page.evaluate('() => document.querySelector(".story-img").naturalHeight') == 1920, 'imagen 1080 x 1920')
    if SHOTS:
        data = page.evaluate('() => { const i = document.querySelector(".story-img"), c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext("2d").drawImage(i, 0, 0); return c.toDataURL("image/png"); }')
        import base64; (SHOTS / 'c-historia.png').write_bytes(base64.b64decode(data.split(',')[1]))
    shot(page, 'd-hoja')
    page.click('dialog [data-close]')
    page.evaluate("() => import('./js/story.js').then(m => m.shareWeek('2026-12-07'))")
    page.wait_for_selector('.story-img'); page.wait_for_function('() => document.querySelector(".story-img").naturalWidth === 1080')
    if SHOTS:
        data = page.evaluate('() => { const i = document.querySelector(".story-img"), c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext("2d").drawImage(i, 0, 0); return c.toDataURL("image/png"); }')
        (SHOTS / 'c2-historia-real.png').write_bytes(base64.b64decode(data.split(',')[1]))
    page.click('dialog [data-close]')
    # Muñeco
    page.goto(URL + '#/cuerpo'); page.wait_for_selector('.avatar-svg'); ok(page.locator('.avatar-svg .tattoo').count() == 1, 'el muñeco lleva el tatuaje en el antebrazo')
    ok(page.locator('.levels li').count() == 7, 'leyenda con los 7 grupos'); page.click('[data-days="30"]'); shot(page, 'e-munheco-mes')
    page.locator('.avatar').screenshot(path=str(SHOTS / 'e-munheco-zoom.png')) if SHOTS else None
    page.click('[data-view=back]'); ok(page.locator('.avatar-svg .tattoo').count() == 0, 'la espalda no muestra el tatuaje'); shot(page, 'f-munheco-espalda')
    ok(not errors, f'sin errores en consola {errors}')
    ctx.close()
