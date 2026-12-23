const LADO = 800;

/**
 * Deixa a foto escolhida pronta para enviar: quadrada, pequena e em JPEG. É o navegador que abre o arquivo, então a
 * foto do celular chega em pé e sem pesar na internet de quem envia.
 */
export async function prepararFoto(arquivo: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return arquivo;
  let imagem: ImageBitmap;
  try {
    imagem = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('Não conseguimos abrir essa foto. Escolha outra.');
  }
  const corte = Math.min(imagem.width, imagem.height);
  const lado = Math.min(LADO, corte);
  const tela = document.createElement('canvas');
  tela.width = lado;
  tela.height = lado;
  const desenho = tela.getContext('2d');
  if (!desenho) return arquivo;
  desenho.fillStyle = '#fff';
  desenho.fillRect(0, 0, lado, lado);
  desenho.imageSmoothingQuality = 'high';
  desenho.drawImage(imagem, (imagem.width - corte) / 2, (imagem.height - corte) / 2, corte, corte, 0, 0, lado, lado);
  imagem.close();
  return new Promise((ok, falha) =>
    tela.toBlob((pronta) => (pronta ? ok(pronta) : falha(new Error('Não conseguimos abrir essa foto. Escolha outra.'))), 'image/jpeg', 0.85),
  );
}

/** O tipo com que o arquivo vai para o servidor, que só recebe JPG ou PNG. */
export function tipoDaFoto(foto: Blob): string {
  return foto.type === 'image/png' ? 'image/png' : 'image/jpeg';
}
