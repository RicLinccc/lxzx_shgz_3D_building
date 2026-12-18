$w = [Runtime.InteropServices.Marshal]::GetActiveObject("Word.Application")
$d = $w.Documents.Item(1)
$i = 0
$out = @()
foreach ($p in $d.Paragraphs) { $i++; $t = $p.Range.Text -replace "[
a]", ""; $style = $p.Style.NameLocal; $out += ("{0}`t[{1}]`t{2}" -f $i, $style, $t) }
$out -join "`n" | Set-Content -Path E:\CppProject\lxzx\doc1.txt -Encoding UTF8
"OK " + $w.Documents.Item(1).FullName