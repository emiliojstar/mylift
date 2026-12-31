"""Prueba de extremo a extremo en un navegador con pantalla de iPhone.
Uso:  pip install playwright && python tests/e2e.py [carpeta_capturas]"""
import functools, http.server, json, sys, tempfile, threading, datetime
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{server.server_port}/'
errors = []

def ok(cond, what):
    if not cond: raise AssertionError(what)
    print('OK ', what)

def shot(page, name):
    if SHOTS: page.wait_for_timeout(350); page.screenshot(path=str(SHOTS / f'{name}.png'))

with sync_playwright() as p, tempfile.TemporaryDirectory() as profile:
    def launch():
        ctx = p.chromium.launch_persistent_context(profile, viewport={'width': 390, 'height': 844},
            device_scale_factor=2, has_touch=True, is_mobile=True, locale='es-ES', accept_downloads=True)
        page = ctx.pages[0] if ctx.pages else ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
        page.goto(URL); page.wait_for_selector('h1')
        return ctx, page

    def create(page, name, muscle):
        page.goto(URL + '#/ejercicios'); page.click('[data-new]')
        page.fill('dialog [name=name]', name)
        page.click(f'dialog label:has(input[value={muscle}])')
        page.click('dialog .btn.primary'); page.wait_for_selector('.sets')

    def pending(page): return page.locator('[data-pending]')
    def add_set(page, kg, reps):
        if pending(page).count() == 0: page.click('[data-add]')
        n = page.locator('.set[data-id]').count()
        row = pending(page).first
        row.locator('[name=weight]').fill(kg); row.locator('[name=reps]').fill(reps)
        row.locator('[data-save]').click()
        expect(page.locator('.set[data-id]')).to_have_count(n + 1)

    def saved(page):
        return page.eval_on_selector_all('.set[data-id]', 'els => els.map(e => [...e.querySelectorAll("input")].map(i => i.value))')

    ctx, page = launch()
    shot(page, '00-vacio')
    create(page, 'Jalón espalda barra', 'espalda')
    page.fill('.datepick input', (datetime.date.today() - datetime.timedelta(days=4)).isoformat())
    page.wait_for_selector('.session-head h2:has-text("Sesión del")')
    for kg, r in [('60', '12'), ('65', '10'), ('65', '9')]: add_set(page, kg, r)
    page.fill('.datepick input', datetime.date.today().isoformat())
    page.wait_for_selector('.session-head h2:has-text("Hoy")')
    ok(pending(page).count() == 3, 'recupera las 3 series de la última sesión')
    ok(pending(page).nth(1).locator('[name=weight]').input_value() == '65', 'sugiere los pesos anteriores')
    ok(page.locator('.set[data-id]').count() == 0, 'las sugerencias no se guardan solas')
    pending(page).first.locator('[data-save]').click()
    page.wait_for_selector('.set[data-id]')
    ok(saved(page) == [['60', '12']], 'un toque guarda la serie sugerida')
    add_set(page, '67,5', '8')
    pending(page).first.locator('[name=weight]').fill('70')      # escrito sin guardar
    page.fill('.note textarea', 'Agarre ancho'); page.wait_for_timeout(300)
    shot(page, '01-registrar')

    ctx.close(); ctx, page = launch()                            # cerrar y volver a abrir
    page.click('a.workout:has-text("Jalón espalda barra")'); page.wait_for_selector('.sets')
    ok(saved(page) == [['60', '12'], ['67,5', '8']], 'las series siguen tras cerrar el navegador')
    ok(pending(page).first.locator('[name=weight]').input_value() == '70', 'lo escrito sin guardar también')
    ok(page.locator('.note textarea').input_value() == 'Agarre ancho', 'la nota sigue')

    page.locator('.set[data-id]').first.locator('[name=reps]').fill('11'); page.wait_for_timeout(400)
    page.reload(); page.wait_for_selector('.sets')
    ok(saved(page)[0] == ['60', '11'], 'editar una serie se guarda solo')
    page.locator('[data-remove]').first.click(); page.wait_for_selector('.toast button')
    page.click('.toast button'); expect(page.locator('.set[data-id]')).to_have_count(2)
    ok(True, 'eliminar serie y deshacer')
    before = pending(page).count(); page.click('[data-add]')
    ok(pending(page).count() == before + 1, 'añadir serie')
    page.click('[data-drop]')
    ok(pending(page).count() == before, 'quitar pendiente')

    page.click('[data-tab=history]'); ok(page.locator('.history li').count() == 2, 'historial con 2 sesiones')
    page.click('.compare summary'); shot(page, '02-historial')
    page.click('[data-tab=chart]'); page.wait_for_selector('.chart svg')
    for m in ['maxReps', 'totalReps', 'e1rm', 'maxWeight']: page.click(f'[data-metric={m}]')
    for per in ['1', '3', '6', '12', 'all']: page.click(f'[data-period="{per}"]')
    ok('67,5' in page.inner_text('.records'), 'récord de peso correcto')
    shot(page, '03-progreso-ejercicio')

    for name, muscle in [('Press inclinado mancuernas', 'pecho'), ('Curl bíceps polea', 'biceps'),
                         ('Elevaciones laterales polea', 'hombros'), ('Remo máquina convergente', 'espalda')]:
        create(page, name, muscle)
    page.goto(URL + '#/')
    ok(page.locator('a.workout').count() == 1 and page.inner_text('.day-top h1') == 'Hoy', 'el diario abre en Hoy con lo de hoy')
    shot(page, '09-diario')
    page.locator('.day-jumps [data-day]').first.click()
    ok('60×12' in page.inner_text('.day-zone') and page.locator('[data-today]').count() == 1, 'saltar al entreno anterior')
    shot(page, '10-dia-anterior')
    page.click('a.workout'); page.wait_for_selector('.sets')
    ok('Sesión del' in page.inner_text('.session-head') and len(saved(page)) == 3, 'abre el ejercicio en ese día')
    page.click('.back'); page.click('[data-today]')
    page.click('[data-week="-7"]'); ok(page.locator('.week button').count() == 7 and page.locator('a.workout').count() == 0, 'semana anterior')
    page.click('[data-today]'); page.click('.dock a'); page.fill('#q', 'biceps pol')
    ok(page.locator('.list-zone a.ex').count() == 1, 'buscador sin tildes')
    page.fill('#q', ''); shot(page, '04-ejercicios')
    page.click('[data-new]'); page.fill('dialog [name=name]', 'jalon ESPALDA barra')
    page.click('dialog label:has(input[value=espalda])'); page.click('dialog .btn.primary')
    ok('Ya tienes' in page.inner_text('dialog .error'), 'no permite ejercicios duplicados')
    shot(page, '05-nuevo'); page.click('dialog [data-close]')

    page.click('a.ex:has-text("Remo")'); page.click('.more'); page.click('[data-del]'); page.click('[data-ok]')
    page.wait_for_selector('.week'); page.goto(URL + '#/ejercicios'); page.wait_for_selector('#q'); ok(page.locator('a.ex:has-text("Remo")').count() == 0, 'eliminar ejercicio')
    # Salud: se pega el texto del Atajo
    hoy = datetime.date.today()
    dias = [(hoy - datetime.timedelta(days=i)).isoformat() for i in range(9, -1, -1)]
    lineas = ['#pasos-fecha'] + [f'{d}T12:00:00+01:00' for d in dias] + ['#pasos-valor'] + [str(5000 + i * 700) for i in range(10)]
    lineas += ['#pulso-fecha'] + [f'{d}T12:00:00+01:00' for d in dias] + ['#pulso-valor'] + [str(62 + i % 4 * 3) for i in range(10)]
    lineas += ['#sueno-inicio'] + [f'{d}T00:10:00+01:00' for d in dias] + ['#sueno-fin'] + [f'{d}T0{6 + i % 2}:40:00+01:00' for i, d in enumerate(dias)] + ['#sueno-fase'] + ['Básico'] * 10
    page.goto(URL + '#/salud'); page.wait_for_selector('.dock input[type=file]', state='attached'); shot(page, 'salud-vacia')
    def pegar(texto):
        if page.locator('[data-manual]').is_hidden(): page.click('text=Con un Atajo')
        page.click('[data-manual]'); page.fill('dialog textarea', texto); page.click('dialog .btn.primary')
    pegar('esto no es'); ok('no son datos' in page.locator('.toast').inner_text(), 'salud rechaza texto ajeno')
    page.click('dialog [data-close]')
    pegar('\n'.join(lineas)); page.wait_for_selector('[data-chart=steps] svg')
    ok(page.locator('.chart svg').count() == 3, 'salud muestra las tres gráficas'); shot(page, 'salud-datos')
    page.reload(); page.wait_for_selector('[data-chart=sleep] svg')
    ok(True, 'los datos de salud se conservan al recargar')
    page.context.grant_permissions(['clipboard-read', 'clipboard-write']); page.click('text=Con un Atajo')
    page.evaluate('t => navigator.clipboard.writeText(t)', '\n'.join(lineas)); page.click('[data-paste]')
    page.wait_for_selector('.toast'); ok('Sin cambios' in page.locator('.toast').inner_text(), 'pegar dos veces no duplica')

    # Exportación de la app Salud (zip con nombres en español)
    import zipfile, io
    def rec(tipo, ini, fin, valor, origen='Nothing X'):
        return f'<Record type="{tipo}" sourceName="{origen}" startDate="{ini} +0100" endDate="{fin} +0100" value="{valor}"/>\n'
    xml = '<?xml version="1.0" encoding="UTF-8"?>\n<HealthData>\n'
    for d in dias:
        xml += rec('HKQuantityTypeIdentifierStepCount', f'{d} 09:00:00', f'{d} 09:10:00', 8000)
        xml += rec('HKQuantityTypeIdentifierStepCount', f'{d} 09:00:00', f'{d} 09:10:00', 7000, 'iPhone')
        xml += rec('HKQuantityTypeIdentifierHeartRate', f'{d} 10:00:00', f'{d} 10:00:00', 70)
        xml += rec('HKCategoryTypeIdentifierSleepAnalysis', f'{d} 00:00:00', f'{d} 08:00:00', 'HKCategoryValueSleepAnalysisAsleepCore')
    xml += '</HealthData>'
    zpath = Path(profile) / 'exportar.zip'
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('apple_health_export/exportar_cda.xml', '<x/>' * 100000)
        z.writestr('apple_health_export/exportar.xml', xml)
    page.locator('.dock input[type=file]').set_input_files(str(zpath))
    expect(page.locator('.weight-now').first).to_contain_text('8000')
    ok('8 h 00' in page.locator('.weight-now').nth(1).inner_text(), 'importa el zip de Salud sin sumar dos veces los pasos')
    shot(page, 'salud-zip')

    page.goto(URL + '#/datos'); page.click('[data-restore]'); page.wait_for_timeout(200)
    page.goto(URL + '#/ejercicios'); ok(page.locator('a.ex:has-text("Remo")').count() == 1, 'recuperarlo')

    page.goto(URL + '#/cuerpo')
    for days, kg in [(95, '81'), (30, '79,4'), (0, '78,2')]:
        page.click('[data-new]'); page.fill('dialog [name=weight]', kg)
        page.fill('dialog [name=date]', (datetime.date.today() - datetime.timedelta(days=days)).isoformat())
        page.click('dialog .btn.primary'); page.wait_for_selector('dialog', state='detached')
    ok(page.locator('.history li').count() == 3 and '78,2' in page.inner_text('.weight-now'), 'registro corporal')
    page.wait_for_selector('#sw-chart svg'); ok('del peso corporal' in page.inner_text('#strength'), 'fuerza frente a peso')
    shot(page, '06-cuerpo')
    page.goto(URL + '#/progreso'); page.wait_for_selector('.group'); page.click('.group summary'); shot(page, '07-evolucion')
    page.click('[data-tab=volume]'); total = page.inner_text('.big-num b'); ok(total == str(2 + (3 if datetime.date.today().weekday() >= 4 else 0)), 'volumen de la semana'); page.click('[data-step="-1"]') if page.locator('[data-step="-1"]').is_enabled() else None
    page.click('[data-tab=frequency]'); ok(page.locator('.tiles dd').count() == 3, 'frecuencia'); page.click('[data-scope=year]'); page.click('[data-scope=all]')

    page.goto(URL + '#/datos')
    with page.expect_download() as d: page.click('[data-export]')
    ok(d.value.suggested_filename == 'mylift-copia.json', 'nombre de copia fijo')
    backup = Path(d.value.path()).read_text()
    ok(len(json.loads(backup)['sets']) == 5, 'copia de seguridad completa')
    copy = Path(profile) / 'copia.json'; copy.write_text(backup)
    page.set_input_files('input[type=file]', str(copy)); page.click('[data-ok]')
    page.wait_for_selector('.toast:has-text("0 nuevos, 0 actualizados")'); ok(True, 'reimportar no duplica')
    # Recordatorio: sin copia reciente aparece una vez al día; el aviso lleva a Datos.
    page.evaluate("localStorage.removeItem('lastBackup'); localStorage.removeItem('backupAsked')")
    page.goto(URL + '#/'); page.reload()
    page.wait_for_selector('.toast:has-text("última copia")'); ok(True, 'recordatorio de copia')
    page.click('.toast button'); page.wait_for_selector('h1:has-text("Datos")'); ok(True, 'el aviso lleva a Datos')
    page.reload(); page.wait_for_timeout(1500); ok(page.locator('.toast:has-text("última copia")').count() == 0, 'no repite el mismo día')
    page.evaluate("localStorage.setItem('backupAsked',''); localStorage.setItem('lastBackup', new Date().toISOString().slice(0,10))")
    page.reload(); page.wait_for_timeout(1500); ok(page.locator('.toast:has-text("última copia")').count() == 0, 'sin aviso con copia reciente')
    ctx.close()

    fresh = p.chromium.launch(); page = fresh.new_page(viewport={'width': 390, 'height': 844})
    page.goto(URL + '#/datos'); page.wait_for_selector('input[type=file]', state='attached')
    page.set_input_files('input[type=file]', str(copy)); page.click('[data-ok]')
    page.wait_for_selector('.toast:has-text("nuevos")')
    ok('5 series' in page.inner_text('#app'), 'restaurar en un dispositivo vacío')
    bad = Path(profile) / 'mala.json'; bad.write_text('{"app":"otra"}')
    page.set_input_files('input[type=file]', str(bad)); page.click('[data-ok]')
    page.wait_for_selector('.toast:has-text("no es una copia")'); ok(True, 'rechaza archivos ajenos')

    page.goto(URL); page.evaluate('() => navigator.serviceWorker.ready.then(() => 1)'); page.reload()
    server.shutdown(); server.server_close()
    page.context.set_offline(True); page.reload(); page.wait_for_selector('.week')
    ok(True, 'abre sin conexión')
    page.set_viewport_size({'width': 1280, 'height': 800}); shot(page, '08-escritorio')
    fresh.close()

ok(not errors, f'sin errores en consola {errors}')
