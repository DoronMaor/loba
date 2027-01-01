# Smoke test against the local development API with active Israeli GTFS data.
$ErrorActionPreference = 'Stop'
$container = docker compose -f compose.yaml -f compose.dev.yaml ps -q api
$token = ((docker inspect $container | ConvertFrom-Json).Config.Env |
    Where-Object { $_ -like 'LOBA_DEV_API_TOKEN=*' }) -replace '^LOBA_DEV_API_TOKEN='
$headers = @{ Authorization = "Bearer $token" }
foreach ($term in '6', '60', '2א') {
    $query = [uri]::EscapeDataString($term)
    $lines = (Invoke-RestMethod "http://127.0.0.1:8080/api/v1/lines?q=$query&limit=40" -Headers $headers).lines
    if (!$lines -or $lines[0].shortName -ne $term) { throw "Expected exact match first for $term" }
    $seenPrefix = $false
    foreach ($line in $lines) {
        if (!$line.shortName.StartsWith($term)) { throw "Unrelated line for $term" }
        if ($line.shortName -ne $term) { $seenPrefix = $true }
        elseif ($seenPrefix) { throw "Exact match after prefix for $term" }
    }
    Write-Output "$term passed ($($lines.Count) lines)"
}

# Synthetic points exercise independent rankings over the same national feed.
function Invoke-NearbySearch([string]$Path, [string]$Point) {
    Invoke-RestMethod "http://127.0.0.1:8080/api/v1/$Path" -Headers $headers -Method Post -ContentType 'application/json' -Body $Point
}
$leaders = foreach ($point in '{"lat":32.8,"lon":35.0}', '{"lat":31.78,"lon":35.22}') {
    $all = (Invoke-NearbySearch 'lines?q=6&limit=200' $point).lines
    $first = (Invoke-NearbySearch 'lines?q=6&limit=1' $point).lines[0]
    if ($first.id -ne $all[0].id -or $first.shortName -ne '6' -or $null -eq $first.distanceMeters) {
        throw 'Expected closest exact match before result limit'
    }
    if (!$first.nearestStopName) { throw 'Missing nearest boarding label' }
    $last = -1
    foreach ($line in $all) {
        if ($line.shortName -ne '6') { break }
        if ($null -eq $line.distanceMeters) { continue }
        if ($line.distanceMeters -lt $last) { throw 'Exact matches out of distance order' }
        $last = $line.distanceMeters
    }
    $term = [uri]::EscapeDataString('מרכז')
    $station = (Invoke-NearbySearch "stops/search?q=$term&limit=1" $point).stops[0]
    if ($null -eq $station.distanceMeters) { throw 'Missing station distance' }
    $place = (Invoke-NearbySearch "places/search?q=$term&limit=1" $point).places[0]
    if (!$station.id -or $place.id -ne "gtfs-stop:$($station.id)") { throw 'Planning and station results disagree' }
    $first.id
}
if ($leaders[0] -eq $leaders[1]) { throw 'Expected different local lines in distant cities' }
Write-Output 'Proximity ranking passed'

$lines = (Invoke-RestMethod 'http://127.0.0.1:8080/api/v1/lines?q=276&limit=40' -Headers $headers).lines
$sample = $lines | Where-Object { $_.shortName -eq '276' -and $_.destinationName -and $_.originName } | Select-Object -First 1
if (!$sample -or $sample.destinationName -match '<->|_|-\d+#?$' -or $sample.nearestStopName) { throw 'Invalid public labels' }
$detail = Invoke-RestMethod "http://127.0.0.1:8080/api/v1/lines/$($sample.id)" -Headers $headers
if ($detail.destinationName -ne $sample.destinationName -or $detail.directionId -ne $sample.directionId) { throw 'Search and detail disagree' }
$term = [uri]::EscapeDataString($sample.destinationName)
$found = (Invoke-RestMethod "http://127.0.0.1:8080/api/v1/lines?q=$term&limit=40" -Headers $headers).lines
if (!$found.Count) { throw 'Missing destination search results' }
Write-Output 'Passenger label and detail checks passed'
