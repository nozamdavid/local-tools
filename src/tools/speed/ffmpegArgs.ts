export const num = (n: number) => String(parseFloat(n.toFixed(4)));

// atempo only accepts 0.5–2.0 per stage, so split larger or smaller factors into a chain.
function buildAtempoChain(speed: number): string {
  const stages: number[] = [];
  let remaining = speed;
  while (remaining > 2) {
    stages.push(2);
    remaining /= 2;
  }
  while (remaining < 0.5) {
    stages.push(0.5);
    remaining /= 0.5;
  }
  stages.push(remaining);
  return stages.map((s) => `atempo=${num(s)}`).join(',');
}

/**
 * Changes speed by moving timestamps, and keeps every source frame. FFmpeg otherwise drops frames to hold the
 * source frame rate. The finer time base keeps the closer timestamps distinct and evenly spaced.
 */
export function buildSpeedArgs(input: string, output: string, speed: number, keepAudio: boolean): string[] {
  const audioArgs = keepAudio ? ['-af', buildAtempoChain(speed), '-c:a', 'aac', '-b:a', '128k'] : ['-an'];
  return [
    '-i',
    input,
    '-vf',
    `settb=1/90000,setpts=PTS/${num(speed)},scale=trunc(iw/2)*2:trunc(ih/2)*2`,
    '-fps_mode',
    'passthrough',
    '-enc_time_base',
    '1:90000',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    ...audioArgs,
    '-movflags',
    '+faststart',
    output,
  ];
}
