import qrcode from 'qrcode-generator';

/**
 * O que vai no QR da carteirinha: "VP" e o id do animal sem os hífens. Só letras e números, porque o leitor USB
 * "digita" o código e sinais mudam conforme o teclado. O código só identifica o animal: abrir a ficha exige o login
 * da equipe.
 */
export function codigoDoPet(animalId: string): string {
  return 'VP' + animalId.replace(/-/g, '').toUpperCase();
}

/** O id do animal, se o texto lido é o código de uma carteirinha. */
export function petDoCodigo(texto: string): string | null {
  const m = /^VP([0-9A-F]{8})([0-9A-F]{4})([0-9A-F]{4})([0-9A-F]{4})([0-9A-F]{12})$/i.exec(texto.trim());
  return m ? m.slice(1).join('-').toLowerCase() : null;
}

/** O QR da carteirinha, como imagem pronta para um <img>. */
export function qrDoPet(animalId: string): string {
  const qr = qrcode(0, 'M');
  qr.addData(codigoDoPet(animalId), 'Alphanumeric');
  qr.make();
  return qr.createDataURL(8, 16);
}
