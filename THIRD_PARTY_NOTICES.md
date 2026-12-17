# Komponen pihak ketiga

Bidak dirilis dengan lisensi GNU GPL versi 3 atau yang lebih baru (lihat `LICENSE`).
Komponen di bawah ini milik pihak lain dan tetap memakai lisensinya masing-masing.

## Didistribusikan ke browser pengguna

| Komponen | Pemilik | Lisensi | Sumber |
|---|---|---|---|
| Stockfish.js 19.0.2, varian lite-single (`public/stockfish/`) | Chess.com, LLC; berbasis Stockfish oleh T. Romstad, M. Costalba, J. Kiiski, G. Linscott dan kontributor lain | GPL-3.0 | https://github.com/nmrugg/stockfish.js/tree/v19.0.2 |
| Gambar bidak catur bawaan (lewat react-chessboard) | Colin M.L. Burnett (Cburnett), Wikimedia Commons | GPL, BSD 3-Clause, GFDL, atau CC BY-SA 3.0 (pilih salah satu) | https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces |
| react-chessboard 5 | Ryan Gregory | MIT | https://github.com/Clariity/react-chessboard |
| chess.js 1.4 | Jeff Hlywa | BSD-2-Clause | https://github.com/jhlywa/chess.js |
| Next.js 16, React 19 | Vercel, Inc.; Meta Platforms, Inc. | MIT | https://github.com/vercel/next.js, https://github.com/facebook/react |
| Klien Supabase (`@supabase/*`) | Supabase, Inc. | MIT | https://github.com/supabase/supabase-js |
| @dnd-kit | Claudéric Demers | MIT | https://github.com/clauderic/dnd-kit |
| Font Geist dan Geist Mono | The Geist Project Authors | SIL OFL 1.1 | https://github.com/vercel/geist-font |
| Font Fraunces | The Fraunces Project Authors | SIL OFL 1.1 | https://github.com/undercasetype/Fraunces |

Dependensi tidak langsung lainnya memakai lisensi MIT, ISC, 0BSD, Apache-2.0, atau BSD.
Daftar lengkapnya ada di `package-lock.json`.

## Hanya di server, tidak dikirim ke browser

| Komponen | Pemilik | Lisensi | Sumber |
|---|---|---|---|
| web-push 4.0.0 (Edge Function `push-send`) | Marco Castelluccio dan kontributor web-push-libs | MPL-2.0 | https://github.com/web-push-libs/web-push |

## Metode, bukan kode

Rumus akurasi permainan (`lib/analysis/accuracy.ts`) ditulis ulang dari metode yang
dipublikasikan Lichess di https://lichess.org/page/accuracy. Tidak ada kode Lichess yang disalin.

## Teks lisensi

- GPL-3.0: `LICENSE` dan `public/stockfish/COPYING.txt`.
- MIT dan BSD: ikut di folder tiap paket di `node_modules` setelah `npm install`.
- SIL Open Font License 1.1, berlaku untuk font Geist, Geist Mono, dan Fraunces:

```
Copyright 2024 The Geist Project Authors (https://github.com/vercel/geist-font.git)
Copyright 2018 The Fraunces Project Authors (https://github.com/undercasetype/Fraunces)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded, 
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```
