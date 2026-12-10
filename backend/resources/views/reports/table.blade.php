<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>{{ $report['title'] }}</title>
<style>
  * { font-family: DejaVu Sans, sans-serif; }
  body { direction: rtl; font-size: 12px; color: #0F2A22; }
  h1 { font-size: 18px; color: #0F7A55; margin-bottom: 4px; }
  .meta { color: #555; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: right; }
  th { background: #F2F8F4; }
  .totals { margin-top: 16px; }
  .totals li { margin-bottom: 2px; }
</style>
</head>
<body>
<h1>{{ $report['title'] }}</h1>
<p class="meta">
  وفّر — {{ now()->format('Y-m-d H:i') }}
  @if(!empty($report['branch_name'])) — {{ $report['branch_name'] }}@endif
  @if(!empty($report['from'])) — من {{ $report['from'] }} إلى {{ $report['to'] }}@endif
</p>
<table>
  <thead>
    <tr>
      @foreach($report['columns'] as $label)
        <th>{{ $label }}</th>
      @endforeach
    </tr>
  </thead>
  <tbody>
    @forelse($report['rows'] as $row)
      <tr>
        @foreach(array_keys($report['columns']) as $key)
          <td>{{ $row[$key] ?? '' }}</td>
        @endforeach
      </tr>
    @empty
      <tr><td colspan="{{ count($report['columns']) }}">لا توجد بيانات.</td></tr>
    @endforelse
  </tbody>
</table>
@if(!empty($report['totals']))
<ul class="totals">
  @foreach($report['totals'] as $key => $value)
    <li>{{ $key }}: {{ $value ?? '—' }}</li>
  @endforeach
</ul>
@endif
</body>
</html>
