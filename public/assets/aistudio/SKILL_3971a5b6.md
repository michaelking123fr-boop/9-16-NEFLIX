---
name: documental-netflix
description: Crea documentales cinematográficos tipo Netflix en español (1080p, a color) sobre cualquier tema, en un solo tablero de investigación: mapa real del mundo con relieve, fotos clavadas, notas, sellos y una cámara que viaja sin cortes, sincronizados con la voz del usuario. Úsala cuando pidan un documental o contar una historia en video.
---

# Documental tipo Netflix

Basada en la idea de la skill de documentales de AI Xentra. Contornos del mapa: Natural Earth (dominio público).

## La regla más importante
**No edites ni reescribas nada de `scripts/` ni de `datos/`.** Tu trabajo es investigar, conseguir las fotos y escribir `guion.json`. El motor ya hace el mapa, la cámara, el sonido y el video. Si algo falla, corrige `guion.json` o las fotos y vuelve a ejecutar.

Habla siempre en español, con tildes. Avanza una etapa por vez y espera la respuesta del usuario.

## Cómo se ve
Un solo mapa gigante para todo el video. Cada escena clava sus fotos en un punto del mapa y la **cámara viaja** de un grupo a otro, sin cortes ni diapositivas. Al final se aleja y muestra todo el caso unido con hilos, se oscurece el fondo, sale el título de cierre en blanco con interferencia y funde a negro. Todo eso lo hace el motor solo.

## Etapa 1. Tema
Sirve para cualquier tema. Muestra tres listas de 4 títulos con gancho y pide elegir uno o escribir el suyo:
1. **Noticias recientes**
2. **Historia** (guerras, espionaje, imperios, crímenes)
3. **Misterios y tecnología** (hackers, espacio, OVNIs, ciencia)

Busca en internet antes de proponer. No presentes temas dudosos como si fueran hechos.

## Etapa 2. Duración
Pregunta cuánto debe durar, de **60 segundos a 20 minutos** (opciones: 1, 3, 5, 10 o 20). Recomienda **1 minuto** para la primera vez y avisa que más de 5 minutos tarda bastante en armarse (usa `--max-segundos`).

## Etapa 3. Historia, guion y fotos
1. Investiga y verifica nombres, fechas y cifras. Lo que no esté confirmado se dice como «se cree» o no se dice.
2. Escribe la narración (unas 140 palabras por minuto). Empieza con la frase más fuerte de la historia. Números escritos en letras.
3. Entrega la narración **en un solo bloque**, para que el usuario grabe o genere la voz en MP3.
4. Consigue las fotos (2 o 3 por escena), cada una de **1000 píxeles o más**:
   - Si puedes generar imágenes, créalas tú: «fotografía documental realista, luz de cine, sin texto».
   - Si no, entrega la lista con el nombre de cada archivo y un texto listo para generarla.
   - De personas reales, pide primero una foto de uso libre. Si es generada, el pie dice «Recreación».
   - Si el usuario manda sus fotos, úsalas.
5. Espera el MP3.

## Etapa 4. Armar el video
1. Guarda las fotos en `fotos/` y la voz como `voz.mp3`.
2. Escribe `guion.json` (formato abajo). La suma de todas las `narracion` debe ser **exactamente** el texto de la voz, en el mismo orden: de ahí salen los tiempos.
3. Revisa: `python scripts/motor.py guion.json --fotos fotos --voz voz.mp3 --revisar` y atiende los `AVISO`.
4. Mira las vistas: `python scripts/motor.py guion.json --fotos fotos --voz voz.mp3 --vistas vistas.jpg`. Si un texto sale cortado o una foto no corresponde, corrige `guion.json`.
5. Renderiza: `python scripts/motor.py guion.json --fotos fotos --voz voz.mp3 --salida documental.mp4`
   - Si tu entorno limita el tiempo de ejecución, agrega `--max-segundos 120` y repite el mismo comando hasta que diga `LISTO`. No borres la carpeta `_partes` entre repeticiones.
6. Entrega `documental.mp4` y di qué fotos faltaron, si faltó alguna.

No cambies el volumen de la voz ni la proceses.

## Cómo armar un buen guion visual
- Una escena cada 8 a 15 segundos (1 minuto son 5 a 6 escenas).
- Alterna escenas de fotos y de mapa. Si la historia tiene lugares, usa una o dos **escenas de mapa**.
- Escenas de mapa: **2 o 3 lugares** y de 12 a 16 segundos, para que la cámara vuele sin prisa.
- Pon `ubicacion` (latitud y longitud) en cada escena de fotos: ahí se clavan sus fotos y hasta ahí viaja la cámara.
- Historias sin lugares (espacio, tecnología, consejos): omite `ubicacion` y `lugares`; queda el mapamundi de fondo. Si prefieres otro fondo, pon en `mapa`, arriba del todo, una imagen grande propia.

## Formato de `guion.json`

```json
{
  "titulo": "El código que cambió una guerra",
  "subtitulo": "Inglaterra, 1940",
  "cierre": "Y el secreto duró décadas",
  "ubicacion": {"lat": 51.99, "lon": -0.74},
  "escenas": [
    {
      "narracion": "Durante años, nadie supo que una máquina leía los mensajes del enemigo.",
      "color": "rojo",
      "etiqueta": "El secreto",
      "fecha": "1940",
      "sello": "Top secret",
      "frase": "Nadie podía saberlo",
      "fotos": [
        {"archivo": "maquina.jpg", "pie": "La máquina", "circulo": true},
        {"archivo": "mensaje.jpg", "pie": "El mensaje"}
      ],
      "nota": {"titulo": "Expediente", "lineas": ["Cifrado diario", "Millones de claves"]}
    },
    {
      "narracion": "Las señales salían de Berlín, cruzaban media Europa y terminaban descifradas en una mansión del campo inglés, donde cientos de personas trabajaban día y noche.",
      "color": "azul",
      "lugar": "Europa",
      "etiqueta": "La ruta",
      "fecha": "1941",
      "frase": "Cada señal era interceptada",
      "lugares": [
        {"nombre": "Berlín", "dato": "Sale el mensaje", "lat": 52.52, "lon": 13.40},
        {"nombre": "Bletchley Park", "dato": "Se descifra", "lat": 51.99, "lon": -0.74}
      ]
    },
    {
      "narracion": "Decían que era imposible de romper. Se equivocaban.",
      "color": "naranja",
      "lugar": "Bletchley Park",
      "etiqueta": "La respuesta",
      "fecha": "1942",
      "fotos": [{"archivo": "equipo.jpg", "pie": "El equipo"}],
      "tesis": {"tachado": "Un código imposible", "respuesta": "Roto"}
    }
  ]
}
```

| Campo | Qué hace | Límite |
|---|---|---|
| `titulo`, `subtitulo` | Rótulo de apertura | título de 8 palabras como máximo |
| `cierre` | Título final sobre todo el tablero | 8 palabras |
| `ubicacion` | Punto del mapa donde se clavan las fotos (general o por escena) | `lat`, `lon` |
| `color` (arriba del todo) | Estilo del mapa: antiguo (por defecto), natural, azul, verde, violeta o naranja | opcional |
| `mapa` (arriba del todo) | Imagen propia que reemplaza al mapa; en `lugares` usa `x` e `y` de 0 a 1 | opcional |
| `narracion` | Texto que se oye en la escena | obligatorio |
| `color` (en la escena) | rojo, azul, naranja, verde o violeta para sus rótulos | cambia entre escenas |
| `lugar` + `fecha` | Tarjeta grande de año al entrar | `fecha` corta |
| `etiqueta` | Nombre de la escena, arriba | 3 palabras |
| `frase` | Rótulo de abajo | 6 palabras |
| `sello` | Sello rojo con golpe de sonido | 2 palabras |
| `fotos` | Fotos impresas con hilo rojo; `circulo: true` rodea el centro | 4 contando la nota |
| `nota` | Apunte que se teclea solo; subraya la primera línea | 3 líneas cortas |
| `lugares` | Mapa real: la cámara vuela, rodea en rojo y traza la ruta | 2 o 3; sin fotos ni nota en esa escena |
| `tesis` | Tacha una idea y escribe la respuesta | una o dos veces por video |

Las coordenadas de `lugares` deben ser las reales: búscalas, no las inventes.
