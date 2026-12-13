# Rebuilds website/data/questions.js from the quiz files in questions-DEV.
# Run it again whenever you add or change a quiz file:
#   powershell -ExecutionPolicy Bypass -File .\update-questions.ps1

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$src  = Join-Path $root 'questions-DEV'
$out  = Join-Path $root 'website\data\questions.js'

$sha = [System.Security.Cryptography.SHA1]::Create()
function Get-QId([string]$text) {  # stem + correct answer, so reworded variants stay separate
  $norm  = ($text.ToLowerInvariant() -replace '\s+', ' ').Trim()
  $bytes = $sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($norm))
  -join ($bytes[0..4] | ForEach-Object { $_.ToString('x2') })
}

$files = Get-ChildItem (Join-Path $src '*.json') |
  Sort-Object { [int](($_.BaseName -replace '\D', ' ').Trim().Split(' ')[0]) }

$questions = [ordered]@{}
$quizzes   = @()
$warnings  = @()

foreach ($f in $files) {
  $data = Get-Content $f.FullName -Raw -Encoding UTF8 | ConvertFrom-Json
  $num  = [int](($f.BaseName -replace '\D', ' ').Trim().Split(' ')[0])
  $ids  = @()
  foreach ($q in $data) {
    $opts = @($q.options | ForEach-Object { [string]$_ })
    $ans  = [int]$q.correct_option - 1
    if ($ans -lt 0 -or $ans -ge $opts.Count) {
      $warnings += "$($f.Name) Q$($q.number): correct_option out of range, skipped"; continue
    }
    if ($q.correct_answer -and $opts[$ans] -ne [string]$q.correct_answer) {
      $warnings += "$($f.Name) Q$($q.number): correct_option and correct_answer disagree (using correct_option)"
    }
    $id = Get-QId ($q.question + "|" + $opts[$ans])
    if ($questions.Contains($id)) {
      $prev = $questions[$id]
      if ($prev.o[$prev.a] -ne $opts[$ans]) {
        $warnings += "$($f.Name) Q$($q.number): same question as an earlier quiz but a different correct answer"
      }
    } else {
      $questions[$id] = [ordered]@{ q = [string]$q.question; o = $opts; a = $ans }
    }
    if ($ids -notcontains $id) { $ids += $id }
  }
  $quizzes += [ordered]@{ id = $num; file = $f.Name; ids = $ids }
}

$bank = [ordered]@{
  generated = (Get-Date).ToString('yyyy-MM-dd HH:mm')
  quizzes   = $quizzes
  questions = $questions
}
$json = $bank | ConvertTo-Json -Depth 6 -Compress
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
[IO.File]::WriteAllText($out, "window.QUIZ_BANK = $json;`n", (New-Object Text.UTF8Encoding($false)))

Write-Host ("Wrote {0}: {1} quizzes, {2} unique questions" -f $out, $quizzes.Count, $questions.Count)
$warnings | ForEach-Object { Write-Warning $_ }
