/**
 * Hand-written offline translations for languages the online provider cannot
 * translate. Every array follows OFFLINE_KEYS in order; a missing value falls
 * back to the English source string so a catalogue can be extended gradually.
 *
 * These are the high-frequency interface labels that repeat across the public
 * site, client portal and back office. Language selection still works for all
 * other locales through the online translation proxy.
 */
export const OFFLINE_KEYS = [
  "Home", "About", "Products", "Plans", "FAQ", "Contact",
  "Deposit", "Withdraw", "Place a Trade", "View all", "Search", "Notifications",
  "Save changes", "Cancel", "Try again", "Copy", "Close", "All", "None",
  "Demo", "Language", "Sign in", "Sign out", "Open account", "Go to dashboard",
  "Back to home", "Support", "Terms", "Privacy", "Welcome back",
  "Status", "Amount", "Duration", "Password", "Available balance",
  "Email address", "First name", "Last name", "Name", "Role",
  "Asset", "Instrument", "Side", "Price", "Type", "Action", "Actions",
  "Active", "Approved", "Pending", "Pending review", "Submitted", "Created",
  "Approved volume", "Trade volume", "Total trades", "Total requests", "Total referrals",
  "Demo balance", "Demo trading", "Demo trades", "Investment plans", "All plans",
  "Active plans", "Copy trading", "Referral program", "Loan applications", "Withdrawal requests",
  "Markets", "Instruments", "Ledger", "Audit log", "Users", "Permissions", "Payout",
  "Minimum", "Next", "Previous", "Identity verification", "Profile settings",
] as const;

function catalogue(values: readonly string[]): Record<string, string> {
  const result: Record<string, string> = {};
  OFFLINE_KEYS.forEach((key, index) => {
    result[key] = values[index] ?? key;
  });
  return result;
}

/** Norwegian Nynorsk. */
const nn = catalogue([
  "Heim", "Om", "Produkt", "Planar", "Ofte stilte spørsmål", "Kontakt",
  "Set inn", "Ta ut", "Legg inn ein handel", "Sjå alle", "Søk", "Varsel",
  "Lagre endringar", "Avbryt", "Prøv igjen", "Kopier", "Lukk", "Alle", "Ingen",
  "Demo", "Språk", "Logg inn", "Logg ut", "Opne konto", "Gå til oversikt",
  "Tilbake til heim", "Støtte", "Vilkår", "Personvern", "Velkomen tilbake",
  "Status", "Beløp", "Varigheit", "Passord", "Tilgjengeleg saldo",
  "E-postadresse", "Fornamn", "Etternamn", "Namn", "Rolle",
  "Eigedom", "Instrument", "Side", "Pris", "Type", "Handling", "Handlingar",
  "Aktiv", "Godkjend", "Ventar", "Ventar på gjennomgang", "Sendt inn", "Oppretta",
  "Godkjent volum", "Handelsvolum", "Totalt antal handlar", "Totalt antal førespurnader", "Totalt antal tilvisingar",
  "Demosaldo", "Demohandel", "Demohandlar", "Investeringsplanar", "Alle planar",
  "Aktive planar", "Kopihandel", "Tilvisingsprogram", "Lånesøknader", "Uttaksførespurnader",
  "Marknader", "Instrument", "Hovudbok", "Revisjonslogg", "Brukarar", "Løyve", "Utbetaling",
  "Minimum", "Neste", "Førre", "Identitetsverifisering", "Profilinnstillingar",
]);

/** Romansh (Sursilvan). */
const rm = catalogue([
  "Chasa", "Davart", "Products", "Plans", "Qs frequencies", "Contact",
  "Depositar", "Retirar", "Far ina transacziun", "Vair tuts", "Tschertgar", "Notificaziuns",
  "Salvar las midadas", "Cancellar", "Provar anc ina giada", "Copiar", "Serrar", "Tuts", "Nagin",
  "Demo", "Linguatg", "S'annunziar", "Sortir", "Avrir in conto", "Ir a la panoramica",
  "Enavos a la chasa", "Sustain", "Cundiziuns", "Confidentialitad", "Benvegnius enavos",
  "Status", "Montant", "Durada", "Pled-pass", "Saldo disponibel",
  "Adressa d'e-mail", "Prenom", "Cognom", "Num", "Rolla",
  "Bain", "Instrument", "Verta", "Pretsch", "Tip", "Acziun", "Acziuns",
  "Activ", "Approbat", "Pendent", "Pendent da revisiun", "Suttamess", "Creat",
  "Volum approbat", "Volum da transacziuns", "Transacziuns totalas", "Dumondas totalas", "Referenzas totalas",
  "Saldo demo", "Transacziuns demo", "Commerz demo", "Plans d'investiment", "Tuts ils plans",
  "Plans activs", "Copiar commerz", "Programm da referenzas", "Dumondas da prestit", "Dumondas da retirada",
  "Mercats", "Instruments", "Cudesch da debit e credit", "Protocols da controll", "Utilisaders", "Permessiuns", "Pagament",
  "Minimal", "Proxim", "Precedent", "Verificaziun d'identitad", "Configuraziun dal profil",
]);

/** Sardinian. */
const sc = catalogue([
  "Domu", "Subra de", "Produtos", "Planos", "Dimandas frecuentes", "Contatu",
  "Depositu", "Retirada", "Fai una tratativa", "Bidi totu", "Chirca", "Notificas",
  "Sarva is mudaduras", "Anula", "Proa torra", "Copia", "Serra", "Totu", "Nuddu",
  "Demo", "Limba", "Intrai", "Essi", "Aberi unu contu", "Bae a sa panoramica",
  "Torra a domu", "Suportu", "Conditziones", "Intimidade", "Benbeniddu torra",
  "Istadu", "Importu", "Durada", "Passeparola", "Saldu disponibile",
  "Indirizzu de posta eletrònica", "Nòmine", "Cognòmine", "Nòmine", "Ruolo",
  "Bene", "Istrumentu", "Ladu", "Prezu", "Tipu", "Azione", "Aziones",
  "Attivu", "Aprobadu", "Pendente", "Pendente de revisione", "Inviadu", "Creadu",
  "Volume aprobadu", "Volume de tratativas", "Tratativas totales", "Richiestas totales", "Referimentos totales",
  "Saldu demo", "Tratativas demo", "Tratativas demo", "Planos de investimentu", "Totu is planos",
  "Planos attivos", "Copiare tratativas", "Programma de referimentos", "Dimandas de prestitu", "Richiestas de retirada",
  "Mercados", "Istrumentos", "Libru contabile", "Registru de controllu", "Utentes", "Permissos", "Pagamentu",
  "Mìnimu", "Siguente", "Precedente", "Verifica de identidade", "Impostatziones de profilo",
]);

/** Aragonese. */
const an = catalogue([
  "Inicio", "Sobre", "Productos", "Plans", "Preguntas frecuents", "Contacto",
  "Deposito", "Retirada", "Fer una operación", "Veyer todo", "Buscar", "Notificacions",
  "Guardar os cambeos", "Cancelar", "Tornar a probar", "Copiar", "Zarrar", "Todo", "Dengún",
  "Demo", "Idioma", "Sintrar", "Salir", "Abrir una cuenta", "Ir a o panel",
  "Tornar a l'inicio", "Soporte", "Condicions", "Privacitat", "Bienvenito tornar",
  "Estato", "Cantidat", "Durada", "Contrasenya", "Saldo disponible",
  "Adreza de correu", "Nombre", "Apellito", "Nombre", "Rol",
  "Activo", "Instrumento", "Lado", "Prezzo", "Tipo", "Acción", "Accions",
  "Activo", "Aprobau", "Pendient", "Pendient de revisión", "Enviato", "Creyato",
  "Volumen aprobato", "Volumen d'operacions", "Operacions totals", "Solicitutz totals", "Referencias totals",
  "Saldo demo", "Operacions demo", "Operacions demo", "Plans d'inversión", "Toz os plans",
  "Plans activos", "Copiar operacions", "Programa de referencias", "Solicitutz de préstamo", "Solicitutz de retirada",
  "Mercatos", "Instrumentos", "Libro contable", "Registro d'auditoría", "Usuarios", "Permisos", "Pago",
  "Minimo", "Siguient", "Anterior", "Verificación d'identidat", "Configuración d'o perfil",
]);

/** Walloon. */
const wa = catalogue([
  "Måjhon", "A propôs", "Prodûts", "Plans", "Dovbans questions", "Contacte",
  "Deposåjhe", "Retirer", "Faire on martchî", "Vey tot", "Cweri", "Notificåcions",
  "Schaper les candjmints", "Casse", "Riprover", "Copîyer", "Cloûre", "Tot", "Rén",
  "Demo", "Lingaedje", "Intrer", "Sortir", "Ouvri on conte", "Aler å tablô d' bord",
  "Ritorner a måjhon", "Soport", "Condicions", "Vicårdje", "Benvnu ritorner",
  "Statut", "Montant", "Durêye", "Madjhou", "Solde dispônibe",
  "Adresse d' emey", "Prumî no", "No d' famile", "No", "Role",
  "Bin", "Instrument", "Costé", "Pris", "Sôre", "Accîon", "Accîons",
  "Actif", "Aprové", "Attendant", "Attendant l' examen", "Evoyî", "Fît",
  "Volumme aprové", "Volumme di martchîs", "Martchîs totals", "Demandes totales", "Referinces totales",
  "Solde demo", "Martchîs demo", "Martchîs demo", "Plans d' investixhmint", "Tots les plans",
  "Plans actifs", "Copîyer les martchîs", "Programme di referinces", "Demandes di prêt", "Demandes di retiråjhe",
  "Martchîs", "Instruments", "Live contåbe", "Djournå d' audit", "Uzeus", "Permissyons", "Payåjhe",
  "Minimum", "Shuvant", "Precédent", "Verificåjhe d' identité", "Parametres do profil",
]);

/** Interlingua. */
const ia = catalogue([
  "Initio", "A proposito", "Productos", "Planos", "Questiones frequente", "Contacto",
  "Deposito", "Retirada", "Placiar un commerci", "Vider toto", "Cercar", "Notificationes",
  "Salvar le modificationes", "Annular", "Tentar de novo", "Copiar", "Clauder", "Omnes", "Nulle",
  "Demo", "Lingua", "Logar se", "Exir", "Aperir un conto", "Ir al tabular",
  "Retornar al initio", "Supporte", "Conditiones", "Confidentialitate", "Benvenite de novo",
  "Stato", "Summa", "Duration", "Contrasigno", "Saldo disponibile",
  "Adresse de posta electronic", "Nomine", "Cognomine", "Nomine", "Rol",
  "Bene", "Instrumento", "Lato", "Precio", "Typo", "Action", "Actiones",
  "Active", "Approbate", "Pendente", "Pendente de revision", "Submittite", "Create",
  "Volumine approbate", "Volumine de commercio", "Commercios total", "Requestas total", "Referentias total",
  "Saldo demo", "Commercio demo", "Commercios demo", "Planos de investimento", "Omnes le planos",
  "Planos active", "Copiar commercio", "Programma de referentias", "Requestas de prestito", "Requestas de retirada",
  "Mercatos", "Instrumentos", "Libro contabile", "Registro de revision", "Usatores", "Permittimentos", "Pagamento",
  "Minimo", "Sequente", "Precedente", "Verification de identitate", "Configuration del profilo",
]);

/** Interlingue (Occidental). */
const ie = catalogue([
  "Initie", "A proposit", "Productes", "Planos", "Questiones frequent", "Contacte",
  "Deposite", "Retirada", "Placiar un comercie", "Vider tot", "Cercar", "Notificationes",
  "Salvar le modificationes", "Annular", "Probar denove", "Copiar", "Clauder", "Tot", "Null",
  "Demo", "Lingue", "Intrar", "Exir", "Aperir un conto", "Ir al tabul",
  "Retornar al initie", "Suporte", "Conditiones", "Confidentialitá", "Benvenit denove",
  "Statu", "Summa", "Duration", "Contrasigno", "Saldo disponibil",
  "Adresse de posta electronic", "Nomine", "Cognomine", "Nomine", "Rol",
  "Bene", "Instrument", "Lato", "Precie", "Typo", "Action", "Actiones",
  "Activ", "Approbate", "Pendent", "Pendent de revision", "Submittet", "Creat",
  "Volume approbat", "Volume de comercie", "Comercies total", "Requestes total", "Referenties total",
  "Saldo demo", "Comercie demo", "Comercies demo", "Planos de investiment", "Tot le planos",
  "Planos activ", "Copiar comercie", "Programma de referentie", "Requestes de prestatie", "Requestes de retirada",
  "Mercatos", "Instrumentes", "Libre contabil", "Registre de revision", "Usatores", "Permissiones", "Pagament",
  "Minim", "Sequent", "Precedent", "Verification de identité", "Configuration del profil",
]);

/** Ido. */
const io = catalogue([
  "Domo", "Pri", "Produkta", "Plani", "Frequenti questioni", "Kontakto",
  "Depozo", "Retiro", "Facar komerco", "Vidar omna", "Serchar", "Notifiki",
  "Salvar la chanjuri", "Nuligar", "Provar itere", "Kopiar", "Klozar", "Omna", "Nula",
  "Demo", "Linguo", "Enirar", "Ekirar", "Apertar konto", "Irar a la panelo",
  "Retroirar a hemo", "Suporto", "Kondicioni", "Privateso", "Bonvenir itere",
  "Stato", "Sumo", "Durado", "Pasvorto", "Disponibla saldo",
  "Retpost-adreso", "Nomo", "Famili-nomo", "Nomo", "Rolo",
  "Havajo", "Instrumento", "Lato", "Prezo", "Tipo", "Ago", "Agi",
  "Aktiva", "Aprobata", "Pendanta", "Pendanta reviziono", "Sendita", "Kreita",
  "Aprobata volumen", "Komerco-volumen", "Totala komerci", "Totala demandi", "Totala referi",
  "Demo-saldo", "Demo-komerco", "Demo-komerci", "Investo-plani", "Omna plani",
  "Aktiva plani", "Kopiar komercon", "Refero-programo", "Prunto-demandi", "Retiro-demandi",
  "Merkati", "Instrumenti", "Kontolibro", "Revizo-jurnalo", "Uzanti", "Permisi", "Pagamento",
  "Minimume", "Sequanta", "Precedanta", "Identeso-verifiko", "Profil-agordi",
]);

/** Volapük. */
const vo = catalogue([
  "Dom", "Dö", "Prods", "Plans", "Säkäds", "Kontakt",
  "Depos", "Retir", "Mäkön tredi", "Logön vali", "Säkön", "Notifikams",
  "Jelön votükams", "Zapön", "Steifön ufon", "Kopiedön", "Fünön", "Val", "Neb",
  "Demo", "Pük", "Intradön", "Eksön", "Gebön konti", "Gön lü sted",
  "Geön lü dom", "Yüm", "Konditons", "Privat", "Völad geön",
  "Stad", "Möd", "Düät", "Pasvot", "Baisö bälansi",
  "Lepost ladet", "Balnam", "Lätnam", "Nam", "Rol",
  "Völad", "Instrument", "Flan", "Pries", "Tip", "Tät", "Täts",
  "Dädik", "Alovik", "Pendik", "Pendik kritik", "Legivik", "Jafik",
  "Alovik möd", "Treda möd", "Treds valik", "Säkäds valik", "Referäds valik",
  "Demo bälan", "Demo tred", "Demo treds", "Investo plans", "Plans valik",
  "Plans dädik", "Kopiedön tredi", "Referäda program", "Löna säkäds", "Retira säkäds",
  "Bürs", "Instruments", "Kontabuk", "Krita buk", "Uzäbs", "Däläbs", "Giv",
  "Minimum", "Nex", "Vönik", "Identäta krit", "Profil sättings",
]);

/** Cornish. */
const kw = catalogue([
  "Tre", "A-dro dhodho", "Produktys", "Planys", "Govolyon kemmyn", "Kontakt",
  "Deposyt", "Tenna", "Gul treth", "Gwelas oll", "Whilas", "Notyfikashyon",
  "Gwitha an chanjyow", "Kansel", "Assaya arta", "Copia", "Degea", "Oll", "Nagon",
  "Demo", "Yeth", "Sinya yn", "Sinya yn-mes", "Egeryn akont", "Mos dhe'n dashbord",
  "Distref dhe dre", "Skoodhyans", "Termys", "Privatedh", "Dynnargh arta",
  "Statys", "Myns", "Termyn", "Passwer", "Balans kavadow",
  "Adres e-bost", "Hanow kynsa", "Hanow diwettha", "Hanow", "Rol",
  "Asedh", "Instrument", "Rann", "Pris", "Typ", "Gwrians", "Gwryansow",
  "Aktiv", "Aprovyes", "Ow kortos", "Ow kortos adolyans", "Dysmys", "Gwrys",
  "Myns aprovyes", "Myns treth", "Treth oll", "Govolyon oll", "Referyansow oll",
  "Balans demo", "Treth demo", "Treth demo", "Planys envestyans", "Oll an planys",
  "Planys aktiv", "Copia treth", "Program referyans", "Govolyon benthyg", "Govolyon tenna",
  "Marghasow", "Instruments", "Lyver kontys", "Lyver adolyans", "Usyers", "Kummyasow", "Talans",
  "Minimum", "Nessa", "Kyns", "Profyans identita", "Gosodhow profil",
]);

const CATALOGUES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  nn, rm, sc, an, wa, ia, ie, io, vo, kw,
};

/** Locales with an offline catalogue — no upstream request is needed for them. */
export const OFFLINE_LOCALES: readonly string[] = Object.keys(CATALOGUES);

/** Returns the offline translation for a source string, if one exists. */
export function offlineTranslation(locale: string, text: string): string | undefined {
  return CATALOGUES[locale.toLowerCase()]?.[text];
}
