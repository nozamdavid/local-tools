import type { Locale } from '../lib/i18n';

// Labels, notes, progress text and sample content. Spanish, Italian, German, Portuguese, French.
const translations: Record<string, [string, string, string, string, string]> = {
  'This tool stopped responding': [
    'Esta herramienta dejó de funcionar',
    'Questo strumento ha smesso di funzionare',
    'Dieses Tool reagiert nicht mehr',
    'Esta ferramenta deixou de funcionar',
    'Cet outil a cessé de fonctionner',
  ],
  'An unexpected error occurred while running this tool.': [
    'Se produjo un error inesperado al usar esta herramienta.',
    'Si è verificato un errore imprevisto durante l’uso di questo strumento.',
    'Beim Ausführen dieses Tools ist ein unerwarteter Fehler aufgetreten.',
    'Ocorreu um erro inesperado ao usar esta ferramenta.',
    'Une erreur inattendue s’est produite pendant l’utilisation de cet outil.',
  ],
  'Your files stayed on your device and were never uploaded or transmitted.': [
    'Tus archivos no han salido de tu dispositivo: nunca se subieron ni se transmitieron.',
    'I tuoi file sono rimasti sul dispositivo: non sono mai stati caricati né trasmessi.',
    'Deine Dateien sind auf deinem Gerät geblieben und wurden nie hochgeladen oder übertragen.',
    'Os seus ficheiros ficaram no dispositivo e nunca foram enviados nem transmitidos.',
    'Vos fichiers sont restés sur votre appareil et n’ont jamais été envoyés ni transmis.',
  ],
  'Try again': ['Reintentar', 'Riprova', 'Erneut versuchen', 'Tentar novamente', 'Réessayer'],
  'Pages to remove': [
    'Páginas que se eliminarán',
    'Pagine da rimuovere',
    'Zu entfernende Seiten',
    'Páginas a remover',
    'Pages à supprimer',
  ],
  'Pages to extract': [
    'Páginas que se extraerán',
    'Pagine da estrarre',
    'Zu extrahierende Seiten',
    'Páginas a extrair',
    'Pages à extraire',
  ],
  'File structure rewritten (qpdf)': [
    'Estructura del archivo reescrita (qpdf)',
    'Struttura del file riscritta (qpdf)',
    'Dateistruktur neu geschrieben (qpdf)',
    'Estrutura do ficheiro reescrita (qpdf)',
    'Structure du fichier réécrite (qpdf)',
  ],
  'Cross-reference table rebuilt, then rewritten (qpdf)': [
    'Tabla de referencias cruzadas reconstruida y reescrita (qpdf)',
    'Tabella dei riferimenti incrociati ricostruita e riscritta (qpdf)',
    'Querverweistabelle neu aufgebaut und neu geschrieben (qpdf)',
    'Tabela de referências cruzadas reconstruída e reescrita (qpdf)',
    'Table des références croisées reconstruite, puis réécrite (qpdf)',
  ],
  'Pages rendered and rebuilt (pdf.js)': [
    'Páginas renderizadas y reconstruidas (pdf.js)',
    'Pagine renderizzate e ricostruite (pdf.js)',
    'Seiten gerendert und neu aufgebaut (pdf.js)',
    'Páginas renderizadas e reconstruídas (pdf.js)',
    'Pages rendues et reconstruites (pdf.js)',
  ],
  'This is a database container. This browser converter does not open database connections or export query results; export a table or query with LibreOffice Base.':
    [
      'Es un contenedor de base de datos. Este conversor no abre conexiones ni exporta consultas; exporta una tabla o consulta con LibreOffice Base.',
      'È un contenitore di database. Questo convertitore non apre connessioni né esporta i risultati delle query; esporta una tabella o una query con LibreOffice Base.',
      'Dies ist ein Datenbankcontainer. Dieser Konverter öffnet keine Datenbankverbindungen und exportiert keine Abfragen. Exportiere eine Tabelle oder Abfrage mit LibreOffice Base.',
      'É um contentor de base de dados. Este conversor não abre ligações nem exporta resultados de consultas; exporte uma tabela ou consulta com o LibreOffice Base.',
      'Il s’agit d’un conteneur de base de données. Ce convertisseur n’ouvre pas de connexion et n’exporte pas de requêtes ; exportez une table ou une requête avec LibreOffice Base.',
    ],
  'This is an office extension package, not a document. Manage it with the LibreOffice Extension Manager.': [
    'Es un paquete de extensión ofimática, no un documento. Gestiónalo con el gestor de extensiones de LibreOffice.',
    'È un pacchetto di estensione, non un documento. Gestiscilo con il gestore delle estensioni di LibreOffice.',
    'Dies ist ein Office-Erweiterungspaket und kein Dokument. Verwalte es mit dem LibreOffice-Extension-Manager.',
    'É um pacote de extensão, não um documento. Faça a gestão no gestor de extensões do LibreOffice.',
    'Il s’agit d’une extension bureautique et non d’un document. Gérez-la avec le gestionnaire des extensions de LibreOffice.',
  ],
  'PDF, PNG, and JPG exports use the available DOCX renderer; text and HTML exports extract document content.': [
    'Las exportaciones a PDF, PNG y JPG usan el renderizador DOCX disponible; las de texto y HTML extraen el contenido del documento.',
    'Le esportazioni PDF, PNG e JPG usano il renderer DOCX disponibile; quelle in testo e HTML estraggono il contenuto del documento.',
    'PDF-, PNG- und JPG-Exporte nutzen den verfügbaren DOCX-Renderer. Text- und HTML-Exporte extrahieren den Dokumentinhalt.',
    'As exportações PDF, PNG e JPG usam o renderizador DOCX disponível; as de texto e HTML extraem o conteúdo do documento.',
    'Les exports PDF, PNG et JPG utilisent le moteur de rendu DOCX disponible ; les exports texte et HTML extraient le contenu du document.',
  ],
  'Uses the available DOCX content and rendering paths; template layout and advanced fields may differ.': [
    'Usa las opciones disponibles de contenido y renderizado DOCX; el diseño de la plantilla y los campos avanzados pueden variar.',
    'Usa le funzioni di contenuto e rendering DOCX disponibili; il layout del modello e i campi avanzati possono differire.',
    'Nutzt die verfügbare DOCX-Verarbeitung. Vorlagenlayout und erweiterte Felder können abweichen.',
    'Usa o processamento DOCX disponível; o esquema do modelo e os campos avançados podem ser diferentes.',
    'Utilise le traitement DOCX disponible ; la mise en page du modèle et les champs avancés peuvent différer.',
  ],
  'RTF parsing is not supported in the browser. Open it in LibreOffice Writer and export to a supported format.': [
    'El navegador no puede interpretar RTF. Ábrelo en LibreOffice Writer y expórtalo a un formato compatible.',
    'L’analisi RTF non è supportata nel browser. Aprilo in LibreOffice Writer ed esportalo in un formato supportato.',
    'RTF kann im Browser nicht verarbeitet werden. Öffne die Datei in LibreOffice Writer und exportiere sie in ein unterstütztes Format.',
    'O navegador não consegue interpretar RTF. Abra-o no LibreOffice Writer e exporte para um formato suportado.',
    'Le format RTF ne peut pas être analysé dans le navigateur. Ouvrez-le dans LibreOffice Writer et exportez-le dans un format pris en charge.',
  ],
  'Spreadsheet exports use cached cell values. CSV and TSV include only the first sheet; JSON preserves sheet names and values.': [
    'Las exportaciones usan los valores guardados de las celdas. CSV y TSV incluyen solo la primera hoja; JSON conserva los nombres y valores de las hojas.',
    'Le esportazioni usano i valori delle celle memorizzati. CSV e TSV includono solo il primo foglio; JSON conserva nomi e valori dei fogli.',
    'Tabellenexporte verwenden gespeicherte Zellwerte. CSV und TSV enthalten nur das erste Blatt. JSON behält Blattnamen und Werte bei.',
    'As exportações usam os valores guardados das células. CSV e TSV incluem apenas a primeira folha; JSON mantém os nomes e valores das folhas.',
    'Les exports utilisent les valeurs de cellules enregistrées. CSV et TSV ne contiennent que la première feuille ; JSON conserve les noms et les valeurs des feuilles.',
  ],
  'PDF export uses the available presentation renderer; text export extracts slide content.': [
    'La exportación a PDF usa el renderizador de presentaciones disponible; la de texto extrae el contenido de las diapositivas.',
    'L’esportazione PDF usa il renderer di presentazioni disponibile; quella in testo estrae il contenuto delle diapositive.',
    'Der PDF-Export nutzt den verfügbaren Präsentationsrenderer. Der Textexport extrahiert den Folieninhalt.',
    'A exportação PDF usa o renderizador de apresentações disponível; a de texto extrai o conteúdo dos diapositivos.',
    'L’export PDF utilise le moteur de rendu de présentations disponible ; l’export texte extrait le contenu des diapositives.',
  ],
  'Extracts readable spine content in reading order. DRM, remote resources, images, scripts, and book layout are not preserved.': [
    'Extrae el contenido legible en orden de lectura. No se conservan el DRM, los recursos remotos, las imágenes, los scripts ni el diseño del libro.',
    'Estrae il contenuto leggibile nell’ordine di lettura. DRM, risorse remote, immagini, script e layout del libro non vengono conservati.',
    'Extrahiert lesbare Inhalte in Lesereihenfolge. DRM, externe Ressourcen, Bilder, Skripte und Buchlayout bleiben nicht erhalten.',
    'Extrai o conteúdo legível pela ordem de leitura. DRM, recursos remotos, imagens, scripts e o esquema do livro não são preservados.',
    'Extrait le contenu lisible dans l’ordre de lecture. Les DRM, ressources distantes, images, scripts et la mise en page du livre ne sont pas conservés.',
  ],
  'Exports text labels from pages in numeric order. Shapes, connectors, geometry, and visual layout are not preserved.': [
    'Exporta las etiquetas de texto de las páginas en orden numérico. No se conservan las formas, los conectores, la geometría ni el diseño visual.',
    'Esporta le etichette di testo delle pagine in ordine numerico. Forme, connettori, geometria e layout visivo non vengono conservati.',
    'Exportiert Textbeschriftungen der Seiten in numerischer Reihenfolge. Formen, Verbinder, Geometrie und Layout bleiben nicht erhalten.',
    'Exporta as etiquetas de texto das páginas por ordem numérica. Formas, conectores, geometria e esquema visual não são preservados.',
    'Exporte les libellés de texte des pages dans l’ordre numérique. Les formes, connecteurs, la géométrie et la mise en page ne sont pas conservés.',
  ],
  'This legacy Publisher binary is not parsed in the browser. Open it in LibreOffice Draw or Publisher and export to PDF.': [
    'El navegador no puede interpretar este formato antiguo de Publisher. Ábrelo en LibreOffice Draw o Publisher y expórtalo a PDF.',
    'Questo vecchio formato binario di Publisher non può essere letto nel browser. Aprilo in LibreOffice Draw o Publisher ed esportalo in PDF.',
    'Dieses alte Publisher-Format kann im Browser nicht verarbeitet werden. Öffne die Datei in LibreOffice Draw oder Publisher und exportiere sie als PDF.',
    'O navegador não consegue ler este formato binário antigo do Publisher. Abra-o no LibreOffice Draw ou no Publisher e exporte para PDF.',
    'Cet ancien format binaire Publisher ne peut pas être analysé dans le navigateur. Ouvrez-le dans LibreOffice Draw ou Publisher et exportez-le en PDF.',
  ],
  'Remote network url(...) references detected. External fonts and images are blocked by CSP.': [
    'Se detectaron referencias url(...) remotas. La CSP bloquea las fuentes e imágenes externas.',
    'Rilevati riferimenti url(...) remoti. La CSP blocca font e immagini esterni.',
    'Externe url(...)-Verweise erkannt. Externe Schriften und Bilder werden durch die CSP blockiert.',
    'Foram detetadas referências url(...) remotas. A CSP bloqueia tipos de letra e imagens externos.',
    'Références url(...) distantes détectées. Les polices et images externes sont bloquées par la CSP.',
  ],
  'Unterminated CSS comment (/* ... */) detected.': [
    'Se detectó un comentario CSS (/* ... */) sin cerrar.',
    'Rilevato un commento CSS (/* ... */) non chiuso.',
    'Nicht geschlossener CSS-Kommentar (/* ... */) erkannt.',
    'Foi detetado um comentário CSS (/* ... */) por fechar.',
    'Commentaire CSS (/* ... */) non fermé détecté.',
  ],
  'Resulting duration: {duration}': [
    'Duración resultante: {duration}',
    'Durata risultante: {duration}',
    'Resultierende Dauer: {duration}',
    'Duração resultante: {duration}',
    'Durée obtenue : {duration}',
  ],
  'Below 1x slows the video down, above 1x speeds it up.': [
    'Por debajo de 1x, el vídeo va más lento; por encima, más rápido.',
    'Sotto 1x il video rallenta, sopra 1x accelera.',
    'Unter 1x wird das Video langsamer, über 1x schneller.',
    'Abaixo de 1x o vídeo fica mais lento; acima de 1x, mais rápido.',
    'En dessous de 1x, la vidéo ralentit ; au-dessus, elle accélère.',
  ],
  'Text "{text}"': ['Texto "{text}"', 'Testo "{text}"', 'Text "{text}"', 'Texto "{text}"', 'Texte « {text} »'],
  'Initializing AI background removal model…': [
    'Iniciando el modelo de IA para quitar fondos…',
    'Inizializzazione del modello IA per rimuovere lo sfondo…',
    'KI-Modell zum Entfernen des Hintergrunds wird gestartet…',
    'A iniciar o modelo de IA de remoção de fundo…',
    'Initialisation du modèle d’IA de suppression d’arrière-plan…',
  ],
  'Downloading model weights ({percent}%)…': [
    'Descargando el modelo ({percent} %)…',
    'Download del modello ({percent}%)…',
    'Modell wird heruntergeladen ({percent} %)…',
    'A transferir o modelo ({percent}%)…',
    'Téléchargement du modèle ({percent} %)…',
  ],
  'Model ready. Detecting subject…': [
    'Modelo listo. Detectando el sujeto…',
    'Modello pronto. Rilevamento del soggetto…',
    'Modell bereit. Motiv wird erkannt…',
    'Modelo pronto. A detetar o motivo…',
    'Modèle prêt. Détection du sujet…',
  ],
  'Segmenting subject from background…': [
    'Separando el sujeto del fondo…',
    'Separazione del soggetto dallo sfondo…',
    'Motiv wird vom Hintergrund getrennt…',
    'A separar o motivo do fundo…',
    'Séparation du sujet et de l’arrière-plan…',
  ],
  'Running summarization...': [
    'Creando el resumen...',
    'Creazione del riassunto...',
    'Zusammenfassung läuft...',
    'A criar o resumo...',
    'Création du résumé...',
  ],
  'Translating document...': [
    'Traduciendo el documento...',
    'Traduzione del documento...',
    'Dokument wird übersetzt...',
    'A traduzir o documento...',
    'Traduction du document...',
  ],
  'Sample text': ['Texto de ejemplo', 'Testo di esempio', 'Beispieltext', 'Texto de exemplo', 'Exemple de texte'],
  'Your Text Here': ['Tu texto aquí', 'Il tuo testo qui', 'Dein Text hier', 'O seu texto aqui', 'Votre texte ici'],
  'New Text': ['Texto nuevo', 'Nuovo testo', 'Neuer Text', 'Novo texto', 'Nouveau texte'],
  'Note here': ['Escribe una nota', 'Scrivi una nota', 'Notiz hier', 'Nota aqui', 'Votre note ici'],
  'New subtitle text': [
    'Texto del nuevo subtítulo',
    'Testo del nuovo sottotitolo',
    'Neuer Untertiteltext',
    'Texto da nova legenda',
    'Texte du nouveau sous-titre',
  ],
  'TOP TEXT': ['TEXTO SUPERIOR', 'TESTO IN ALTO', 'TEXT OBEN', 'TEXTO SUPERIOR', 'TEXTE DU HAUT'],
  'BOTTOM TEXT': ['TEXTO INFERIOR', 'TESTO IN BASSO', 'TEXT UNTEN', 'TEXTO INFERIOR', 'TEXTE DU BAS'],
  'EXTRA CAPTION': ['TEXTO ADICIONAL', 'TESTO AGGIUNTIVO', 'ZUSATZTEXT', 'TEXTO ADICIONAL', 'TEXTE SUPPLÉMENTAIRE'],
  Elegant: ['Elegante', 'Elegante', 'Elegant', 'Elegante', 'Élégante'],
  Handwriting: ['Manuscrita', 'Scrittura a mano', 'Handschrift', 'Manuscrita', 'Manuscrite'],
  Formal: ['Formal', 'Formale', 'Formell', 'Formal', 'Formelle'],
  Casual: ['Informal', 'Informale', 'Locker', 'Informal', 'Décontractée'],
};

const locales: Locale[] = ['es', 'it', 'de', 'pt', 'fr'];
const messages: Partial<Record<Locale, Record<string, string>>> = { es: {}, it: {}, de: {}, pt: {}, fr: {} };

for (const [source, translated] of Object.entries(translations)) {
  locales.forEach((locale, index) => {
    messages[locale]![source] = translated[index];
  });
}

export { messages };
