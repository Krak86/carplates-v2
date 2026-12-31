//! The one audio format the service takes: a RIFF/WAVE file, 16 kHz mono 16-bit PCM, at most 30 s.
//! The header is checked strictly: every declared size must match the bytes that arrived.

pub const MAX_SECONDS: u32 = 30;
const MAX_DATA: usize = (tinyasr::SAMPLE_RATE * 2 * MAX_SECONDS) as usize;

#[derive(Debug, PartialEq)]
pub enum Reject {
    Format(&'static str),
    TooLong,
}

pub fn parse(body: &[u8]) -> Result<Vec<f32>, Reject> {
    use Reject::Format;
    if body.len() < 12 || &body[0..4] != b"RIFF" || &body[8..12] != b"WAVE" {
        return Err(Format("not a WAV file"));
    }
    if u32_at(body, 4) as usize != body.len() - 8 {
        return Err(Format("wrong RIFF size"));
    }
    let mut rest = &body[12..];
    let mut format_seen = false;
    while rest.len() >= 8 {
        let id = &rest[0..4];
        let size = u32_at(rest, 4) as usize;
        let Some(data) = rest[8..].get(..size) else {
            return Err(Format("truncated chunk"));
        };
        if id == b"fmt " {
            if format_seen || data.len() < 16 {
                return Err(Format("broken fmt chunk"));
            }
            let u16_at = |i: usize| u16::from_le_bytes([data[i], data[i + 1]]);
            // PCM, mono, 16 kHz, 32 000 bytes a second, 2 bytes a frame, 16 bits.
            if u16_at(0) != 1
                || u16_at(2) != 1
                || u32_at(data, 4) != tinyasr::SAMPLE_RATE
                || u32_at(data, 8) != tinyasr::SAMPLE_RATE * 2
                || u16_at(12) != 2
                || u16_at(14) != 16
            {
                return Err(Format("expected 16 kHz mono 16-bit PCM"));
            }
            format_seen = true;
        } else if id == b"data" {
            if !format_seen {
                return Err(Format("data chunk before fmt chunk"));
            }
            if data.len() % 2 != 0 {
                return Err(Format("odd data size"));
            }
            if data.len() > MAX_DATA {
                return Err(Reject::TooLong);
            }
            return Ok(data
                .chunks_exact(2)
                .map(|s| f32::from(i16::from_le_bytes([s[0], s[1]])) / 32768.0)
                .collect());
        }
        // Chunks are padded to an even length.
        rest = rest.get(8 + size + (size & 1)..).unwrap_or_default();
    }
    Err(Format("no data chunk"))
}

fn u32_at(b: &[u8], i: usize) -> u32 {
    u32::from_le_bytes([b[i], b[i + 1], b[i + 2], b[i + 3]])
}

#[cfg(test)]
mod tests {
    use super::{MAX_DATA, Reject, parse};

    fn wav(rate: u32, channels: u16, samples: &[i16]) -> Vec<u8> {
        let mut w = b"RIFF\0\0\0\0WAVEfmt ".to_vec();
        w.extend(16u32.to_le_bytes());
        w.extend(1u16.to_le_bytes());
        w.extend(channels.to_le_bytes());
        w.extend(rate.to_le_bytes());
        w.extend((rate * u32::from(channels) * 2).to_le_bytes());
        w.extend((channels * 2).to_le_bytes());
        w.extend(16u16.to_le_bytes());
        // An unknown chunk of odd length, as ffmpeg writes "LIST".
        w.extend(b"LIST");
        w.extend(3u32.to_le_bytes());
        w.extend(b"abc\0");
        w.extend(b"data");
        w.extend((samples.len() as u32 * 2).to_le_bytes());
        for s in samples {
            w.extend(s.to_le_bytes());
        }
        sized(w)
    }

    /// Writes the RIFF size that matches the length.
    fn sized(mut w: Vec<u8>) -> Vec<u8> {
        let size = w.len() as u32 - 8;
        w[4..8].copy_from_slice(&size.to_le_bytes());
        w
    }

    #[test]
    fn reads_samples_past_other_chunks() {
        assert_eq!(parse(&wav(16_000, 1, &[0, 16_384, -32_768])).unwrap(), [0.0, 0.5, -1.0]);
    }

    #[test]
    fn rejects_other_formats() {
        assert!(parse(&wav(48_000, 1, &[0])).is_err());
        assert!(parse(&wav(16_000, 2, &[0])).is_err());
        assert!(parse(b"OggS").is_err());
        assert!(parse(b"RIFF\x04\0\0\0WAVE").is_err());
    }

    #[test]
    fn rejects_sizes_that_do_not_match() {
        let mut longer = wav(16_000, 1, &[0]);
        longer.push(0);
        assert_eq!(parse(&longer), Err(Reject::Format("wrong RIFF size")));
        let mut cut = wav(16_000, 1, &[0, 0]);
        cut.truncate(cut.len() - 2);
        assert_eq!(parse(&sized(cut)), Err(Reject::Format("truncated chunk")));
    }

    #[test]
    fn caps_the_length_at_30_seconds() {
        let samples = vec![0i16; MAX_DATA / 2 + 1];
        assert_eq!(parse(&wav(16_000, 1, &samples[1..])).unwrap().len(), MAX_DATA / 2);
        assert_eq!(parse(&wav(16_000, 1, &samples)), Err(Reject::TooLong));
    }
}
