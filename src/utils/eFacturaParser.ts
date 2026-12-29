/**
 * Zero-dependency offline parser for electronic invoices:
 * - RO e-Factura / EU UBL 2.1 (Invoice & CreditNote)
 * - IT FatturaPA (FatturaElettronica)
 */

export interface InvoiceParty {
  name: string;
  taxId: string;
  regNo: string;
  address: string;
  iban: string;
}

export interface InvoiceLineItem {
  index: number;
  name: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  vatPercent: string;
  lineTotal: string;
}

export interface ParsedEFactura {
  standard: 'UBL (e-Factura)' | 'FatturaPA';
  invoiceId: string;
  issueDate: string;
  dueDate: string;
  currency: string;
  supplier: InvoiceParty;
  customer: InvoiceParty;
  lines: InvoiceLineItem[];
  subtotal: string;
  taxTotal: string;
  payableTotal: string;
  notes: string[];
}

function firstByLocal(parent: Element | Document | null, localName: string): Element | null {
  if (!parent) return null;
  const all = parent.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) return all[i];
  }
  return null;
}

function allByLocal(parent: Element | Document | null, localName: string): Element[] {
  if (!parent) return [];
  const res: Element[] = [];
  const all = parent.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) res.push(all[i]);
  }
  return res;
}

function textOf(parent: Element | Document | null, localName: string): string {
  return (firstByLocal(parent, localName)?.textContent || '').trim();
}

function parseUblParty(container: Element | null): InvoiceParty {
  const party = firstByLocal(container, 'Party') ?? container;
  const name =
    textOf(firstByLocal(party, 'PartyLegalEntity'), 'RegistrationName') ||
    textOf(firstByLocal(party, 'PartyName'), 'Name');
  const taxId = textOf(firstByLocal(party, 'PartyTaxScheme'), 'CompanyID');
  const regNo = textOf(firstByLocal(party, 'PartyLegalEntity'), 'CompanyID');
  const addrEl = firstByLocal(party, 'PostalAddress');
  const addrParts = [
    textOf(addrEl, 'StreetName'),
    textOf(addrEl, 'CityName'),
    textOf(addrEl, 'CountrySubentity'),
    textOf(addrEl, 'PostalZone'),
    textOf(firstByLocal(addrEl, 'Country'), 'IdentificationCode'),
  ].filter(Boolean);
  return {
    name,
    taxId,
    regNo,
    address: addrParts.join(', '),
    iban: '',
  };
}

function parseUblInvoice(doc: Document): ParsedEFactura {
  const invoiceId = textOf(doc, 'ID');
  const issueDate = textOf(doc, 'IssueDate');
  const dueDate = textOf(doc, 'DueDate');
  const currency = textOf(doc, 'DocumentCurrencyCode');

  const supplier = parseUblParty(firstByLocal(doc, 'AccountingSupplierParty'));
  supplier.iban = textOf(firstByLocal(doc, 'PayeeFinancialAccount'), 'ID');
  const customer = parseUblParty(firstByLocal(doc, 'AccountingCustomerParty'));

  const lineEls = [
    ...allByLocal(doc, 'InvoiceLine'),
    ...allByLocal(doc, 'CreditNoteLine'),
  ];

  const lines: InvoiceLineItem[] = lineEls.map((el, idx) => {
    const qtyEl = firstByLocal(el, 'InvoicedQuantity') ?? firstByLocal(el, 'CreditedQuantity');
    const itemEl = firstByLocal(el, 'Item');
    const priceEl = firstByLocal(el, 'Price');
    const taxEl = firstByLocal(itemEl, 'ClassifiedTaxCategory');
    return {
      index: idx + 1,
      name: textOf(itemEl, 'Name') || textOf(itemEl, 'Description') || `Articol ${idx + 1}`,
      quantity: (qtyEl?.textContent || '').trim(),
      unit: qtyEl?.getAttribute('unitCode') || '',
      unitPrice: textOf(priceEl, 'PriceAmount'),
      vatPercent: textOf(taxEl, 'Percent'),
      lineTotal: textOf(el, 'LineExtensionAmount'),
    };
  });

  const monetary = firstByLocal(doc, 'LegalMonetaryTotal');
  const taxTotalEl = firstByLocal(doc, 'TaxTotal');
  const notes = allByLocal(doc, 'Note')
    .map((n) => (n.textContent || '').trim())
    .filter(Boolean)
    .slice(0, 6);

  return {
    standard: 'UBL (e-Factura)',
    invoiceId,
    issueDate,
    dueDate,
    currency,
    supplier,
    customer,
    lines,
    subtotal: textOf(monetary, 'TaxExclusiveAmount') || textOf(monetary, 'LineExtensionAmount'),
    taxTotal: textOf(taxTotalEl, 'TaxAmount'),
    payableTotal: textOf(monetary, 'PayableAmount') || textOf(monetary, 'TaxInclusiveAmount'),
    notes,
  };
}

function parseFatturaPa(doc: Document): ParsedEFactura {
  const cedente = firstByLocal(doc, 'CedentePrestatore');
  const cessionario = firstByLocal(doc, 'CessionarioCommittente');
  const datiGen = firstByLocal(doc, 'DatiGeneraliDocumento');

  const parseItParty = (el: Element | null): InvoiceParty => {
    const anag = firstByLocal(el, 'Anagrafica');
    const name =
      textOf(anag, 'Denominazione') ||
      [textOf(anag, 'Nome'), textOf(anag, 'Cognome')].filter(Boolean).join(' ');
    const idFisc = firstByLocal(el, 'IdFiscaleIVA');
    const taxId = [textOf(idFisc, 'IdPaese'), textOf(idFisc, 'IdCodice')].filter(Boolean).join('') || textOf(el, 'CodiceFiscale');
    const sede = firstByLocal(el, 'Sede');
    const addr = [
      textOf(sede, 'Indirizzo'),
      textOf(sede, 'NumeroCivico'),
      textOf(sede, 'CAP'),
      textOf(sede, 'Comune'),
      textOf(sede, 'Provincia'),
    ].filter(Boolean).join(', ');
    return { name, taxId, regNo: '', address: addr, iban: '' };
  };

  const supplier = parseItParty(cedente);
  supplier.iban = textOf(firstByLocal(doc, 'DettaglioPagamento'), 'IBAN');
  const customer = parseItParty(cessionario);

  const lineEls = allByLocal(doc, 'DettaglioLinee');
  const lines: InvoiceLineItem[] = lineEls.map((el, idx) => ({
    index: idx + 1,
    name: textOf(el, 'Descrizione') || `Voce ${idx + 1}`,
    quantity: textOf(el, 'Quantita') || '1',
    unit: textOf(el, 'UnitaMisura'),
    unitPrice: textOf(el, 'PrezzoUnitario'),
    vatPercent: textOf(el, 'AliquotaIVA'),
    lineTotal: textOf(el, 'PrezzoTotale'),
  }));

  const riepiloghi = allByLocal(doc, 'DatiRiepilogo');
  const sumField = (field: string) => {
    const vals = riepiloghi.map((r) => Number(textOf(r, field).replace(',', '.'))).filter(Number.isFinite);
    return vals.length ? vals.reduce((a, b) => a + b, 0).toFixed(2) : '';
  };

  return {
    standard: 'FatturaPA',
    invoiceId: textOf(datiGen, 'Numero'),
    issueDate: textOf(datiGen, 'Data'),
    dueDate: textOf(firstByLocal(doc, 'DettaglioPagamento'), 'DataScadenzaPagamento'),
    currency: textOf(datiGen, 'Divisa'),
    supplier,
    customer,
    lines,
    subtotal: sumField('ImponibileImporto'),
    taxTotal: sumField('Imposta'),
    payableTotal: textOf(datiGen, 'ImportoTotaleDocumento'),
    notes: allByLocal(datiGen, 'Causale').map((c) => (c.textContent || '').trim()).filter(Boolean),
  };
}

export async function parseEFacturaXml(file: File): Promise<ParsedEFactura> {
  const raw = await file.text();
  if (/<!DOCTYPE/i.test(raw)) throw new Error('DOCTYPE is not supported');
  const doc = new DOMParser().parseFromString(raw, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new Error('Invalid XML');
  }
  const rootName = doc.documentElement?.localName || '';
  if (/FatturaElettronica/i.test(rootName) || firstByLocal(doc, 'FatturaElettronicaHeader')) {
    return parseFatturaPa(doc);
  }
  if (/Invoice|CreditNote/i.test(rootName) || firstByLocal(doc, 'AccountingSupplierParty')) {
    return parseUblInvoice(doc);
  }
  throw new Error('Unsupported XML invoice');
}
