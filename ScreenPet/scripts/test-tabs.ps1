Add-Type -AssemblyName PresentationFramework
$w=New-Object Windows.Window
$w.Title='Disposable tabs'
$w.Width=540
$w.Height=250
$w.WindowStartupLocation='CenterScreen'
$tabs=New-Object Windows.Controls.TabControl
$one=New-Object Windows.Controls.TabItem
$two=New-Object Windows.Controls.TabItem
$two.Header='Keep this tab'
$button=New-Object Windows.Controls.Button
$button.Content='Close tab'
$button.Add_Click({
  $tabs.Items.Remove($one)
  [Console]::WriteLine('CLOSED')
})
$one.Header=$button
[void]$tabs.Items.Add($one)
[void]$tabs.Items.Add($two)
$tabs.SelectedIndex=0
$w.Content=$tabs
$w.Add_ContentRendered({[void]$w.Activate();[Console]::WriteLine('READY')})
[void]$w.ShowDialog()
