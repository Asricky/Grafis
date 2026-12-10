# Renders the six onboarding tour clips and copies each video and its two stills into ../public/motion.
# Run from this folder: ./render-tour.ps1
$ErrorActionPreference = "Stop"

# Composition id, file name, and the second at which the clip shows its finished state.
$clips = @(
  @{ id = "TourWelcome"; name = "tour-welcome"; ready = "4.17" },
  @{ id = "TourCreate"; name = "tour-create"; ready = "6.00" },
  @{ id = "TourStatus"; name = "tour-status"; ready = "3.70" },
  @{ id = "TourCalendar"; name = "tour-calendar"; ready = "3.80" },
  @{ id = "TourNotif"; name = "tour-notif"; ready = "3.40" },
  @{ id = "TourAccount"; name = "tour-account"; ready = "4.00" }
)

foreach ($c in $clips) {
  $video = "out/$($c.name).mp4"
  npx remotion render $c.id $video --codec=h264 --crf=28 --pixel-format=yuv420p
  if ($LASTEXITCODE -ne 0) { throw "Render failed: $($c.id)" }
  Copy-Item $video "../public/motion/$($c.name).mp4"
  npx remotion ffmpeg -y -i $video -frames:v 1 -q:v 5 "../public/motion/$($c.name)-start.jpg"
  npx remotion ffmpeg -y -ss $c.ready -i $video -frames:v 1 -q:v 5 "../public/motion/$($c.name)-ready.jpg"
}
