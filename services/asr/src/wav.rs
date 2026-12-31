//! The one audio format the service takes: a RIFF/WAVE file, 16 kHz mono 16-bit PCM.

pub fn parse(body: &[u8]) -> Result<Vec<f32>, &'static str> {
    if body.len() < 12 || &body[0..4] != b"RIFF" || &body[8..12] != b"WAVE" {
        return Err("not a WAV file");
    }
    let mut rest = &body[12..];
    let mut format_ok = false;
    while rest.len() >= 8 {
        let id = &rest[0..4];
        let size = u32::from_le_bytes([rest[4], rest[5], rest[6], rest[7]]) as usize;
        // A recorder that streams its output can leave a size larger than the file: take what is there.
        let data = &rest[8..8 + size.min(rest.len() - 8)];
        if id == b"fmt " {
            if data.len() < 16 {
                return Err("broken fmt chunk");
            }
            let u16_at = |i: usize| u16::from_le_bytes([data[i], data[i + 1]]);
            let rate = u32::from_le_bytes([data[4], data[5], data[6], data[7]]);
            if u16_at(0) != 1 || u16_at(2) != 1 || rate != tinyasr::SAMPLE_RATE || u16_at(14) != 16 {
                return Err("expected 16 kHz mono 16-bit PCM");
            }
            format_ok = true;
        } else if id == b"data" {
            if !format_ok {
                return Err("data chunk before fmt chunk");
            }
            return Ok(data
                .chunks_exact(2)
                .map(|s| f32::from(i16::from_le_bytes([s[0], s[1]])) / 32768.0)
                .collect());
        }
        // Chunks are padded to an even length.
        let next = 8usize.saturating_add(size).saturating_add(size & 1);
        rest = rest.get(next..).unwrap_or_default();
    }
    Err("no data chunk")
}

#[cfg(test)]
mod tests {
    use super::parse;

    fn wav(rate: u32, channels: u16, samples: &[i16], data_size: Option<u32>) -> Vec<u8> {
        let size = samples.len() as u32 * 2;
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
        w.extend(data_size.unwrap_or(size).to_le_bytes());
        for s in samples {
            w.extend(s.to_le_bytes());
        }
        w
    }

    #[test]
    fn reads_samples_past_other_chunks() {
        assert_eq!(parse(&wav(16_000, 1, &[0, 16_384, -32_768], None)).unwrap(), [0.0, 0.5, -1.0]);
    }

    #[test]
    fn takes_what_is_there_when_the_size_is_too_large() {
        assert_eq!(parse(&wav(16_000, 1, &[0], Some(u32::MAX))).unwrap(), [0.0]);
    }

    #[test]
    fn rejects_other_formats() {
        assert!(parse(&wav(48_000, 1, &[0], None)).is_err());
        assert!(parse(&wav(16_000, 2, &[0], None)).is_err());
        assert!(parse(b"OggS").is_err());
        assert!(parse(b"RIFF\0\0\0\0WAVE").is_err());
    }
}
