import type { SampleCase } from '../types/documentary';

export const SAMPLE_CASES: SampleCase[] = [
  {
    id: 'carne-picada-1943',
    nombre: 'Operación Carne Picada (1943)',
    periodo: 'España e Inglaterra, 1943',
    descripcion: 'El engaño británico con un falso oficial que desvió al ejército alemán de Sicilia.',
    guion: {
      titulo: 'Operación Carne Picada',
      subtitulo: 'Europa, 1943',
      cierre: 'El engaño que cambió la guerra',
      color: 'antiguo',
      ubicacion: { lat: 37.18, lon: -6.96 },
      escenas: [
        {
          narracion:
            'En la primavera de mil novecientos cuarenta y tres, la inteligencia británica preparó el engaño más audaz de la Segunda Guerra Mundial: un falso oficial con planos secretos para confundir a Berlín.',
          color: 'rojo',
          etiqueta: 'El secreto',
          fecha: 'ABR 1943',
          sello: 'Top secret',
          frase: 'Una identidad fabricada desde cero',
          ubicacion: { lat: 51.51, lon: -0.13 },
          fotos: [
            { archivo: 'mi5_londres.jpg', pie: 'Londres, MI5' },
            { archivo: 'mayor_martin.jpg', pie: 'Mayor William Martin', circulo: true },
          ],
          nota: {
            titulo: 'Expediente',
            lineas: ['Identidad falsa', 'Cartas de amor', 'Billete de teatro'],
          },
        },
        {
          narracion:
            'El diecinueve de abril, el capitán Norman Jewell recibió un cilindro sellado con el cadáver y el maletín encadenado, conservado en hielo seco a bordo del submarino Seraph frente a la costa española.',
          color: 'azul',
          lugar: 'Escocia',
          etiqueta: 'La partida',
          fecha: '19 ABR',
          frase: 'Guardado en hielo seco',
          ubicacion: { lat: 39.8, lon: -4.2 },
          fotos: [
            { archivo: 'maletin_cartas.jpg', pie: 'Maletín y cartas' },
            { archivo: 'norman_jewell.jpg', pie: 'Norman Jewell', circulo: true },
            { archivo: 'cilindro_sellado.jpg', pie: 'Cilindro sellado' },
            { archivo: 'hms_seraph.jpg', pie: 'HMS Seraph' },
          ],
        },
        {
          narracion:
            'La misión zarpó desde Gareloch, en Escocia, descendió en silencio hasta las aguas de Huelva para que la marea dejara el cuerpo en la playa, y las copias acabaron viajando en secreto hasta Berlín.',
          color: 'violeta',
          lugar: 'Europa',
          etiqueta: 'La ruta',
          fecha: 'ABR 1943',
          frase: 'Cada movimiento fue calculado',
          lugares: [
            { nombre: 'Gareloch', dato: 'Zarpa el submarino', lat: 56.07, lon: -4.82 },
            { nombre: 'Huelva', dato: 'Llega a la costa', lat: 37.18, lon: -6.96 },
            { nombre: 'Berlín', dato: 'Copias interceptadas', lat: 52.52, lon: 13.4 },
          ],
        },
        {
          narracion:
            'Al amanecer del treinta de abril, el pescador José Antonio Rey María encontró el cuerpo en Punta Umbría. El maletín fue recuperado y la red de espionaje de Adolf Clauss fotografió cada carta antes de devolverla.',
          color: 'naranja',
          lugar: 'Huelva',
          etiqueta: 'El hallazgo',
          fecha: '30 ABR',
          sello: 'Interceptado',
          frase: 'Hallado al amanecer',
          ubicacion: { lat: 47.0, lon: 22.5 },
          fotos: [
            { archivo: 'costa_huelva.jpg', pie: 'Costa de Huelva' },
            { archivo: 'copias_secretas.jpg', pie: 'Copias secretas' },
          ],
          nota: {
            titulo: 'Punta Umbría',
            lineas: ['José A. Rey María', 'Maletín recuperado', 'Red de Adolf Clauss'],
          },
        },
        {
          narracion:
            'Los altos mandos en Berlín dieron por buenos los documentos falsos. Todo el mundo creyó que la invasión aliada golpearía en Grecia y Cerdeña, pero el objetivo real siempre fue Sicilia.',
          color: 'verde',
          lugar: 'Mediterráneo',
          etiqueta: 'El desenlace',
          fecha: 'JUL 1943',
          ubicacion: { lat: 37.5, lon: 14.0 },
          fotos: [{ archivo: 'desembarco_sicilia.jpg', pie: 'Invasión de Sicilia' }],
          tesis: {
            tachado: 'El ataque sería en Grecia',
            respuesta: 'Sicilia',
          },
        },
      ],
    },
    sugerenciasFotos: {
      'mi5_londres.jpg': 'Oficina de inteligencia británica años 40, lámpara de latón, mapas y expedientes, fotografía documental realista, luz de cine, sin texto.',
      'mayor_martin.jpg': 'Retrato de oficial británico de los años 40 en uniforme naval, iluminación dramática, recreación histórica, sin texto.',
      'maletin_cartas.jpg': 'Maletín de cuero negro antiguo con sobres sellados sobre mesa de madera oscura, luz de ventana, fotografía documental, sin texto.',
      'norman_jewell.jpg': 'Retrato de comandante de submarino británico años 40, gorra naval, estilo archivo histórico en blanco y negro, sin texto.',
      'cilindro_sellado.jpg': 'Marineros de noche en puerto húmedo transportando un gran cilindro metálico sellado entre niebla, fotografía realista de cine, sin texto.',
      'hms_seraph.jpg': 'Submarino británico de la Segunda Guerra Mundial emergiendo al amanecer en mar picado, fotografía documental a color, sin texto.',
      'costa_huelva.jpg': 'Barca de madera vieja varada en una playa desierta de Huelva al amanecer con niebla costera y pinos, fotografía documental, sin texto.',
      'copias_secretas.jpg': 'Mesa de escritorio antigua con lámpara de latón, lupa, rollos de película fotográfica y cartas abiertas, luz dramática, sin texto.',
      'desembarco_sicilia.jpg': 'Flota aliada aproximándose a la costa rocosa de Sicilia al amanecer en 1943, fotografía documental realista a color, sin texto.',
    },
  },
  {
    id: 'codigo-enigma-1940',
    nombre: 'El código que cambió una guerra (1940)',
    periodo: 'Inglaterra, 1940',
    descripcion: 'El caso piloto de SKILL.md: cómo Bletchley Park descifró la máquina Enigma.',
    guion: {
      titulo: 'El código que cambió una guerra',
      subtitulo: 'Inglaterra, 1940',
      cierre: 'Y el secreto duró décadas',
      color: 'antiguo',
      ubicacion: { lat: 51.99, lon: -0.74 },
      escenas: [
        {
          narracion:
            'Durante años, nadie supo que una máquina leía los mensajes del enemigo. Cada madrugada se cambiaban los rotores, generando millones de combinaciones distintas que parecían invulnerables.',
          color: 'rojo',
          etiqueta: 'El secreto',
          fecha: '1940',
          sello: 'Top secret',
          frase: 'Nadie podía saberlo',
          ubicacion: { lat: 51.99, lon: -0.74 },
          fotos: [
            { archivo: 'maquina.jpg', pie: 'La máquina', circulo: true },
            { archivo: 'mensaje.jpg', pie: 'El mensaje' },
          ],
          nota: {
            titulo: 'Expediente',
            lineas: ['Cifrado diario', 'Millones de claves', 'Rotores móviles'],
          },
        },
        {
          narracion:
            'Las señales salían de Berlín, cruzaban media Europa y terminaban descifradas en una mansión del campo inglés, donde cientos de personas trabajaban día y noche en absoluto silencio.',
          color: 'azul',
          lugar: 'Europa',
          etiqueta: 'La ruta',
          fecha: '1941',
          frase: 'Cada señal era interceptada',
          lugares: [
            { nombre: 'Berlín', dato: 'Sale el mensaje', lat: 52.52, lon: 13.4 },
            { nombre: 'Bletchley Park', dato: 'Se descifra', lat: 51.99, lon: -0.74 },
          ],
        },
        {
          narracion:
            'Decían que era imposible de romper. Se equivocaban. Gracias a los matemáticos y a las máquinas electromecánicas, el curso de la guerra cambió para siempre.',
          color: 'naranja',
          lugar: 'Bletchley Park',
          etiqueta: 'La respuesta',
          fecha: '1942',
          ubicacion: { lat: 51.99, lon: -0.74 },
          fotos: [{ archivo: 'equipo.jpg', pie: 'El equipo' }],
          tesis: {
            tachado: 'Un código imposible',
            respuesta: 'Roto',
          },
        },
      ],
    },
    sugerenciasFotos: {
      'maquina.jpg': 'Máquina cifradora mecánica vintage con teclado y rotores sobre escritorio de madera, luz cálida lateral, fotografía documental, sin texto.',
      'mensaje.jpg': 'Hoja de radiograma cifrado en papel envejecido junto a lápiz y auriculares antiguos, fotografía realista, sin texto.',
      'equipo.jpg': 'Mansión inglesa de ladrillo en campo verde con cabañas de madera en 1941, fotografía documental, luz de cine, sin texto.',
    },
  },
  {
    id: 'db-cooper-1971',
    nombre: 'El salto imposible (1971)',
    periodo: 'Noroeste del Pacífico, 1971',
    descripcion: 'El secuestro del vuelo 305 y la desaparición en paracaídas bajo la tormenta.',
    guion: {
      titulo: 'El salto imposible',
      subtitulo: 'Estados Unidos, 1971',
      cierre: 'Un expediente sin resolver',
      color: 'azul',
      ubicacion: { lat: 45.59, lon: -122.6 },
      escenas: [
        {
          narracion:
            'La víspera de Acción de Gracias de mil novecientos setenta y uno, un hombre de traje oscuro abordó el vuelo trescientos cinco con un billete de veinte dólares y una maleta negra.',
          color: 'azul',
          etiqueta: 'El pasajero',
          fecha: '24 NOV 1971',
          sello: 'Clasificado',
          frase: 'Solo pidió cuatro paracaídas',
          ubicacion: { lat: 45.59, lon: -122.6 },
          fotos: [
            { archivo: 'boeing_727.jpg', pie: 'Vuelo 305' },
            { archivo: 'retrato_robot.jpg', pie: 'Retrato robot', circulo: true },
          ],
          nota: {
            titulo: 'Rescate',
            lineas: ['Doscientos mil dólares', 'Billetes de veinte', 'Cuatro paracaídas'],
          },
        },
        {
          narracion:
            'Tras cobrar el rescate en Seattle, el avión despegó rumbo a México con la escalerilla trasera entreabierta. En mitad de la noche, sobre los bosques helados del río Columbia, el sospechoso saltó al vacío.',
          color: 'naranja',
          lugar: 'Cascadia',
          etiqueta: 'El vuelo',
          fecha: 'NOCHE 1971',
          frase: 'Se perdió entre las nubes',
          lugares: [
            { nombre: 'Portland', dato: 'Despega el 727', lat: 45.59, lon: -122.6 },
            { nombre: 'Seattle', dato: 'Entrega del rescate', lat: 47.45, lon: -122.3 },
            { nombre: 'Reno', dato: 'Aterriza vacío', lat: 39.5, lon: -119.77 },
          ],
        },
        {
          narracion:
            'Nueve años después, un niño halló fajos de billetes enterrados en la arena de un río. Las autoridades aseguraron que no pudo sobrevivir al salto, pero jamás encontraron ni rastro de él.',
          color: 'rojo',
          lugar: 'Río Columbia',
          etiqueta: 'El rastro',
          fecha: '1980',
          ubicacion: { lat: 45.65, lon: -122.7 },
          fotos: [{ archivo: 'billetes_rio.jpg', pie: 'Billetes hallados' }],
          tesis: {
            tachado: 'Murió en el bosque',
            respuesta: 'Sin pruebas',
          },
        },
      ],
    },
    sugerenciasFotos: {
      'boeing_727.jpg': 'Avión comercial Boeing 727 estacionado en pista mojada de noche bajo lluvia de 1971, luz de cine, fotografía documental, sin texto.',
      'retrato_robot.jpg': 'Silueta de hombre con traje oscuro y gafas de sol en cabina de avión vintage, estilo archivo policial, sin texto.',
      'billetes_rio.jpg': 'Orilla arenosa y nebulosa de un gran río rodeado de pinos en el noroeste de Estados Unidos al amanecer, fotografía documental, sin texto.',
    },
  },
];

export function joinNarration(caseData: SampleCase['guion']): string {
  return (caseData.escenas || [])
    .map((e) => String(e.narracion || '').trim())
    .filter(Boolean)
    .join(' ');
}
