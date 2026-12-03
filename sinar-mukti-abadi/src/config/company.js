const sma = {
  code: 'sma',
  name: 'CV SINAR MUKTI ABADI',
  title: 'CV Sinar Mukti Abadi',
  shortName: 'SMA',
  tagline: 'Pembelian & Penjualan (PPN)',
  address: 'Kepoh RT 003 RW 007 Bowan, Delanggu, Klaten',
  phone: '',
  npwp: '0301003378877000',
  logo: '/logo.png',
  icon: '/logo-icon.png',
  city: 'Klaten',
  signer: 'Andreas Purwanto',
  sjSigner: 'Reza', // semua surat jalan (SMA & ST) ditandatangani Reza
  bank: { name: 'BRI KCP DELANGGU-KLATEN', accountNo: '2055 - 01 - 000246 - 30 - 0', accountName: 'SINAR MUKTI ABADI' },
  features: {
    purchasing: true,
    inventoryItems: true,
    soLineMode: 'master',
    ppn: true,
    fakturStatuses: ['sudah', 'belum'],
  },
}

// Sinar Teknindo: kode yang sama, hanya penjualan dan tanpa PPN. Build: npm run build:st
const st = {
  ...sma,
  code: 'st',
  name: 'CV SINAR TEKNINDO',
  title: 'CV Sinar Teknindo',
  shortName: 'ST',
  tagline: 'Penjualan Non-PPN',
  npwp: '-',
  address: 'Gawanan, RT 003 RW 011, Colomadu, Karanganyar',
  city: 'Karanganyar',
  signer: 'Reza',
  notaSigner: 'Niken Pangastuti', // nota ST ditandatangani Niken; SJ tetap Reza (sjSigner)
  notaTransfer: ['Pembayaran mohon ditransfer ke BCA', 'Rekening : 079.0302.231', 'Atas Nama : Niken Pangastuti - Cabang Pasar Legi'],
  logo: '/logo-st.png',
  icon: '/logo-icon-st.png',
  bank: null, // rekening SMA atas nama Sinar Mukti Abadi, jangan dipakai untuk ST
  features: {
    purchasing: false,
    inventoryItems: false,
    soLineMode: 'manual',
    ppn: false,
    fakturStatuses: ['tanpa'],
  },
}

export const company = import.meta.env?.VITE_COMPANY === 'st' ? st : sma
export const features = company.features
