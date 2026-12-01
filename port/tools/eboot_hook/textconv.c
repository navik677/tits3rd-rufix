/* Replacement for the game's SceCes based text converters (libfile_vitasavedata.cpp).
   The originals look at the first character only and treat everything else as CP932, so the single-byte Cyrillic
   slots (A0..DF, '^' = Ё, '|' = ё) got truncated or rejected: empty menu items and invalid UTF-8 in save slots. */
typedef unsigned char u8; typedef unsigned int u32;
#ifdef HOST
static int ces_ctx(void *b){(void)b;return 0;}
static int ces_u8_to_mb(const u8*s,u32 n,u32*l,void*c,u8*d,u32 m,u32*o){(void)s;(void)n;(void)l;(void)c;(void)m;d[0]='?';*o=1;return 0;}
#define CTX void*
#else
extern void *ces_ctx(void *buf);
extern int ces_u8_to_mb(const u8 *src, u32 n, u32 *used, void *ctx, u8 *dst, u32 dn, u32 *out);
#endif
enum { LIT, RAW, U8, SJ };
#define CONT(c) (((c) & 0xC0) == 0x80)
__attribute__((noinline)) u32 tok(const u8 *p) { /* class << 8 | length */
    u32 c = p[0], d;
    if (c < 0x80) return c == 7 ? 2 : c == 0x1f ? 3 : 1;
    d = p[1];
    if (c >= 0xE0 && c < 0xF0 && CONT(d) && CONT(p[2])) return U8 << 8 | 3;
    if (((c | 1) == 0xD1 && CONT(d)) || (c == 0xC3 && d == 0x97)) return U8 << 8 | 2;
    if (c >= 0xA0 && c < 0xE0) return RAW << 8 | 1;
    return d ? SJ << 8 | 2 : 1;
}
int is_utf8(const u8 *p) { /* 1: pure ASCII or contains UTF-8 (needs conversion before drawing) */
    u32 t, hi = 0;
    if (!p) return 0;
    for (; *p; p += t & 255) { t = tok(p); if (t >> 8 == U8) return 1; if (t >> 8) hi = 1; }
    return !hi;
}
int to_utf8(u8 *dst, u32 size, const u8 *p) {
    if (dst && size && p) {
        u8 *end = dst + size - 1;
        while (*p) {
            u32 t = tok(p), n = t & 255, cp = 0, i;
            if (t >> 8 == RAW) cp = 0x410 + *p - 0xA0;
            else if (n == 1 && *p == '^') cp = 0x401;
            else if (n == 1 && *p == '|') cp = 0x451;
            else if (t >> 8 == SJ) {
                u32 k = p[0] << 8 | p[1];
                cp = k == 0x8140 ? 0x3000 : k == 0x81F4 ? 0x266A : k == 0x8199 ? 0x2606 : 0;
            }
            if (cp) {
                u32 l = cp < 0x800 ? 2 : 3;
                if (dst + l > end) break;
                if (l == 3) { *dst++ = 0xE0 | cp >> 12; *dst++ = 0x80 | (cp >> 6 & 63); } else *dst++ = 0xC0 | cp >> 6;
                *dst++ = 0x80 | (cp & 63);
            } else {
                if (dst + n > end) break;
                for (i = 0; i < n; i++) *dst++ = p[i];
            }
            p += n;
        }
        *dst = 0;
    }
    return 1;
}
int to_sjis(u8 *dst, u32 size, const u8 *p) {
    u32 buf[32]; void *ctx = 0;
    if (dst && size && p) {
        u8 *end = dst + size - 1; volatile u8 *z = dst;
        while ((u8 *)z <= end) *z++ = 0;
        while (*p) {
            u32 t = tok(p), n = t & 255, i;
            if (t >> 8 == U8) {
                u32 cp = n == 2 ? (p[0] & 31) << 6 | (p[1] & 63) : 0, o = 1;
                if (dst + 2 > end) break;
                if (cp >= 0x410 && cp < 0x450) *dst++ = 0xA0 + cp - 0x410;
                else if (cp == 0x401) *dst++ = '^';
                else if (cp == 0x451) *dst++ = '|';
                else {
                    u32 used = n;
                    if (!ctx) ctx = (void *)ces_ctx(buf);
                    if (!ces_u8_to_mb(p, 4, &used, ctx, dst, 2, &o)) dst += o;
                }
            } else {
                if (dst + n > end) break;
                for (i = 0; i < n; i++) *dst++ = p[i];
            }
            p += n;
        }
        *dst = 0;
    }
    return 1;
}
