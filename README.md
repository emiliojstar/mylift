# MY LIFT

Cuaderno de entrenamiento personal (PWA). HTML, CSS y JavaScript sin dependencias ni compilación.

## Probarla en el ordenador
    python -m http.server 8000      # dentro de esta carpeta
Abre http://localhost:8000 (abrir index.html con doble clic no funciona).

## Instalarla en el iPhone
1. Publica la carpeta en un alojamiento con HTTPS (GitHub Pages, Netlify, Cloudflare Pages).
2. Abre la dirección en Safari, pulsa Compartir y «Añadir a pantalla de inicio».
3. Usa siempre el icono: sus datos son independientes de los de Safari.

No cambies después de dirección: los datos quedan ligados a ella. Si hay que cambiar, exporta una copia antes.

## Uso
- Entrenar: busca el ejercicio; las filas en gris son tu última sesión. ✓ guarda la serie.
- Para corregir un día anterior: Historial, toca la sesión.
- Datos: copia completa (.json), importación sin duplicados y exportación CSV.

## Datos
Se guardan en IndexedDB en cada dispositivo. Todavía no hay sincronización.
Cada registro tiene id único, updatedAt y borrado lógico, y `merge()` (js/db.js) ya fusiona sin duplicar:
es la base para sincronizar más adelante.

## Código
- js/db.js: base de datos y copias
- js/logic.js: 1RM (Epley), récords, tendencias
- js/train, exercise, progress, body, settings: pantallas
- sw.js: funcionamiento sin conexión. **Sube VERSION cada vez que publiques cambios.**

## Pruebas
    node --test tests/logic.test.mjs
    pip install playwright && playwright install chromium && python tests/e2e.py
