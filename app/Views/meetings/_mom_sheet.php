<?php
// Minutes of meeting sheet. Used on screen and in the print view.
// $t translates text when a language is chosen (it returns the text unchanged otherwise). Names, emails and links are never translated.
use App\Services\Actions;
$t = $t ?? fn($s) => (string)$s;
$lang = $lang ?? null;
$where = $m['platform'] === 'inperson' ? ($m['location'] ?: '—') : platform_label($m['platform']) . ($m['join_url'] ? ' · ' . $m['join_url'] : '');
$day = gmdate('l', strtotime($m['meeting_date'] . ' 00:00:00 UTC'));
// Host first, then everyone else by name
$roster = array_merge(array_filter($invitees, fn($i) => (int)$i['id'] === (int)$m['organizer_id']), array_filter($invitees, fn($i) => (int)$i['id'] !== (int)$m['organizer_id']));
$absent = array_filter($roster, fn($i) => (int)$i['attended'] !== 1);
$present = array_filter($roster, fn($i) => (int)$i['attended'] === 1);
$who = fn($i) => $i['name'] . ((int)$i['id'] === (int)$m['organizer_id'] ? ' (' . ($lang ? $t('Chairperson') : 'Chair') . ')' : '');
$p = !empty($print);
$when = $day . ', ' . fmt_date($m['meeting_date']) . ', ' . fmt_range($m);
?>
<article class="<?= $p ? 'paper' : 'mom' ?>" id="mom"<?= $lang ? ' lang="' . e($lang) . '"' : '' ?>>
  <div class="<?= $p ? 'rule' : 'mom-top' ?>">
    <div><div class="<?= $p ? 'pk' : 'eyebrow' ?>"><?= e($orgName ?? '') ?> · <?= e($t('Minutes of Meeting')) ?></div><h1 style="margin-top:4px"><?= e($t($m['title'])) ?></h1></div>
    <div class="mono faint" style="font-size:.8rem;text-align:right">Ref FM-<?= (int)$m['id'] ?>-<?= e(str_replace('-', '', $m['meeting_date'])) ?></div>
  </div>
  <dl>
    <dt><?= e($t('Date & time')) ?></dt><dd><?= e($t($when . ' (' . (int)$m['duration_min'] . ' min)')) ?></dd>
    <dt><?= e($t('Venue')) ?></dt><dd style="overflow-wrap:anywhere"><?= e($where) ?></dd>
    <?php if (!empty($project)): ?><dt><?= e($t('Project')) ?></dt><dd><?= e($t($project['name'])) ?></dd><?php endif; ?>
    <dt><?= e($lang ? $t('Chairperson') : 'Chaired by') ?></dt><dd><?= e($m['organizer_name']) ?><?= !empty($organizerTitle) ? ', ' . e($t($organizerTitle)) : '' ?></dd>
  </dl>

  <section class="att-line"><h3><?= e($t('Attendance')) ?></h3>
    <p><b><?= e($t('Present')) ?> (<?= count($present) ?>/<?= count($invitees) ?>):</b> <?= $present ? e(implode(', ', array_map($who, $present))) : '—' ?></p>
    <?php if ($absent): ?><p><b><?= e($t('Absent')) ?> (<?= count($absent) ?>):</b> <?= e(implode(', ', array_map($who, $absent))) ?></p><?php endif; ?>
  </section>

  <section><h3><?= e($t('Minutes')) ?></h3>
    <?php foreach (array_values($agenda) as $n => $pt): $decision = trim((string)($pt['decision'] ?? '')); ?>
    <div class="adm">
      <p><b><?= e($t('Agenda')) ?> <?= $n + 1 ?>: <?= e($t($pt['title'])) ?></b><?= $pt['presenter_name'] ? ' <span class="tag">· ' . e($pt['presenter_name']) . '</span>' : '' ?><?= $pt['request_status'] === 'approved' ? ' <span class="tag">· ' . e($t('added with the chair’s permission')) . '</span>' : '' ?></p>
      <p><b><?= e($t('Discussion')) ?>:</b> <span class="adm-v"><?= $pt['discussion'] ? e($t($pt['discussion'])) : '<span class="faint">' . e($t('No minutes recorded.')) . '</span>' ?></span></p>
      <p><b><?= e($t('Decision')) ?>:</b> <span class="adm-v"><?= $decision !== '' ? e($t($decision)) : '—' ?></span></p>
    </div>
    <?php endforeach; ?>
  </section>
  <?php if (!empty($declined)): ?>
  <section><h3><?= e($t('Points requested but not added')) ?></h3>
    <ol class="disc">
      <?php foreach ($declined as $d): ?><li><b><?= e($t($d['title'])) ?></b> <span class="tag">· <?= e($t('requested by')) ?> <?= e($d['requester_name'] ?? '') ?></span><p><?= e($t('Declined by')) ?> <?= e($d['reviewer_name'] ?? $t('the chair')) ?><?= $d['review_note'] ? ': ' . e($t($d['review_note'])) : '' ?></p></li><?php endforeach; ?>
    </ol></section>
  <?php endif; ?>
  <section><h3><?= e($t('Action items')) ?></h3>
    <?php if (!$actions): ?><div class="faint"><?= e($t('No action items recorded.')) ?></div><?php else: ?>
    <ol class="disc">
      <?php foreach ($actions as $x): ?><li><?= e($t($x['title'])) ?><p><?= e($x['owner_name']) ?> · <?= e($t(ucfirst($x['priority']))) ?> · <?= e($t('Deadline')) ?> <?= e($t(fmt_date(Actions::effDeadline($x)))) ?><?= $x['new_deadline'] ? ' (' . e($t('revised')) . ')' : '' ?> · <?= Actions::statusPill($x, $t) ?></p></li><?php endforeach; ?>
    </ol><?php endif; ?>
  </section>
  <?php if (!empty($carried)): ?>
  <section><h3><?= e($t('Still pending from earlier meetings')) ?> (<?= count($carried) ?>)</h3>
    <ol class="disc">
      <?php foreach ($carried as $x): ?><li><?= e($t($x['title'])) ?><p><?= e($x['owner_name']) ?> · <?= e($t('Deadline')) ?> <?= e($t(fmt_date(Actions::effDeadline($x)))) ?> · <?= Actions::statusPill($x, $t) ?> · <?= e($t($x['from_title'])) ?>, <?= e(fmt_date($x['from_date'], false)) ?></p></li><?php endforeach; ?>
    </ol>
  </section>
  <?php endif; ?>
  <?php if ($p): ?>
  <div class="signs"><div><span></span><?= e($t('Prepared by')) ?>: <?= e($m['organizer_name']) ?></div><div><span></span><?= e($t('Approved by')) ?></div></div>
  <?php endif; ?>
  <div class="<?= $p ? 'foot' : 'mom-foot' ?>"><?= e($t('Prepared by')) ?> <?= e($m['organizer_name']) ?> · <?= e($t('generated')) ?> <?= e($t(fmt_date(today()))) ?><?= $m['mom_sent_at'] ? ' · ' . e($t('shared with attendees on')) . ' ' . e($t(fmt_local($m['mom_sent_at'], 'j M Y'))) : '' ?>.<?php if (!empty($signature)): ?><br><br><?= nl2br(e($signature)) ?><?php endif; ?></div>
</article>
