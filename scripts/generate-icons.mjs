/**
 * Rasterises the app icons from `icons/*.svg` into `public/`.
 *
 * The PNGs are build output, not source: keeping only the SVGs under version
 * control means the artwork has one place to change, and the repo carries no
 * binaries that can drift out of sync with it.
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = (name) => join(root, 'icons', name)
const target = (name) => join(root, 'public', name)

const OUTPUTS = [
  { from: 'icon.svg', to: 'icon-512.png', size: 512 },
  { from: 'icon.svg', to: 'icon-192.png', size: 192 },
  { from: 'icon.svg', to: 'apple-touch-icon.png', size: 180 },
  { from: 'icon-maskable.svg', to: 'icon-512-maskable.png', size: 512 },
]

await mkdir(join(root, 'public'), { recursive: true })

for (const { from, to, size } of OUTPUTS) {
  const png = await sharp(source(from), { density: 384 })
    .resize(size, size, { fit: 'contain' })
    .png({ compressionLevel: 9, palette: true })
    .toBuffer()

  await writeFile(target(to), png)
  console.log(`icons: ${to} (${size}x${size}, ${png.length} bytes)`)
}
