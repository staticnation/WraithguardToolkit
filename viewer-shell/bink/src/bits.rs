//! The bit reader. Bink reads its bitstreams least-significant bit first from
//! little-endian 32-bit words, which is the same as reading the bytes in order and
//! taking each byte's low bit first.

use crate::error::{BinkError, Result};

/// A least-significant-bit-first reader over a byte slice.
#[derive(Clone)]
pub struct BitReader<'a> {
    data: &'a [u8],
    /// Position in bits from the start of `data`.
    pos: usize,
}

impl<'a> BitReader<'a> {
    pub fn new(data: &'a [u8]) -> Self {
        BitReader { data, pos: 0 }
    }

    /// Bits read so far.
    pub fn position(&self) -> usize {
        self.pos
    }

    /// Bits left.
    pub fn remaining(&self) -> usize {
        (self.data.len() * 8).saturating_sub(self.pos)
    }

    /// Looks at the next `n` (at most 32) bits without consuming them. Bits past
    /// the end read as zero; `skip` is what reports running out.
    pub fn peek(&self, n: u32) -> u32 {
        debug_assert!(n <= 32);
        if n == 0 {
            return 0;
        }
        let byte = self.pos >> 3;
        let shift = (self.pos & 7) as u32;
        let mut acc: u64 = 0;
        for i in 0..5 {
            let b = self.data.get(byte + i).copied().unwrap_or(0);
            acc |= (b as u64) << (8 * i);
        }
        let v = acc >> shift;
        if n == 32 {
            v as u32
        } else {
            (v as u32) & ((1u32 << n) - 1)
        }
    }

    /// Consumes `n` bits; an error if fewer than `n` are left.
    pub fn skip(&mut self, n: u32) -> Result<()> {
        if (n as usize) > self.remaining() {
            self.pos = self.data.len() * 8;
            return Err(BinkError::Truncated("bitstream"));
        }
        self.pos += n as usize;
        Ok(())
    }

    /// Reads `n` (0 to 32) bits as an unsigned number.
    pub fn read(&mut self, n: u32) -> Result<u32> {
        let v = self.peek(n);
        self.skip(n)?;
        Ok(v)
    }

    /// Reads one bit.
    pub fn bit(&mut self) -> Result<bool> {
        Ok(self.read(1)? != 0)
    }

    /// Moves to the next multiple of 32 bits (planes and audio blocks end on one).
    pub fn align32(&mut self) -> Result<()> {
        let rem = self.pos % 32;
        if rem != 0 {
            self.skip((32 - rem) as u32)?;
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_low_bit_first() {
        let mut r = BitReader::new(&[0b1010_0110, 0xFF]);
        assert_eq!(r.read(1).unwrap(), 0);
        assert_eq!(r.read(2).unwrap(), 0b11);
        assert_eq!(r.read(5).unwrap(), 0b10100);
        assert_eq!(r.read(8).unwrap(), 0xFF);
        assert!(r.read(1).is_err());
    }

    #[test]
    fn words_are_little_endian() {
        let mut r = BitReader::new(&[0x78, 0x56, 0x34, 0x12]);
        assert_eq!(r.read(32).unwrap(), 0x1234_5678);
    }

    #[test]
    fn crosses_bytes_and_aligns() {
        let mut r = BitReader::new(&[0xAB, 0xCD, 0xEF, 0x01, 0x23, 0x45, 0x67, 0x89]);
        assert_eq!(r.read(4).unwrap(), 0xB);
        assert_eq!(r.read(12).unwrap(), 0xCDA);
        r.align32().unwrap();
        assert_eq!(r.position(), 32);
        assert_eq!(r.read(32).unwrap(), 0x8967_4523);
        r.align32().unwrap();
        assert_eq!(r.remaining(), 0);
    }

    #[test]
    fn running_out_is_an_error_not_a_panic() {
        let mut r = BitReader::new(&[1, 2, 3]);
        assert!(r.read(25).is_err());
        let mut r = BitReader::new(&[]);
        assert_eq!(r.peek(32), 0);
        assert!(r.bit().is_err());
        assert!(r.align32().is_ok());
    }
}
