"""Costs and expected funds. Checked values carry a source, everything else is listed as an assumption. Output: results/economics.json"""
import json,os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))+'/'; M=json.load(open(R+'results/metrics_kaggle.json'))
if 'operating' not in M: M=json.load(open(R+'data/mac4/metrics.json')); print('WARNING: placeholder operating numbers')
tp=M['operating']['true_pass'][0]; fp=M['operating']['false_pass_same_rescuer'][0]; rec=M['recycled']['false_alarm_new_photo_same_animal']
S=dict(
 visitor_gives=dict(v=.0128,unit='share of website visitors who give, animal groups, median 2025',src='https://mrbenchmarks.com/website-performance'),
 monthly_keep=dict(v=[.90,.81,.71],unit='monthly donors still giving after 2, 7 and 12 months, all sectors 2025',src='https://mrbenchmarks.com/fundraising'),
 fpx_fee=dict(v=1.25,unit='RM per FPX bank payment, Billplz Basic',src='https://www.billplz.com/pricing'),
 min_wage_hour=dict(v=8.72,unit='RM per hour, legal minimum wage today (monthly rate rises from RM1,700 to RM2,000 in June 2027)',src='https://gajiminimum.mohr.gov.my/'),
 workers_paid=dict(v=5.0,unit='USD per month, Cloudflare Workers Paid minimum charge',src='https://developers.cloudflare.com/workers/platform/pricing/'),
 r2_storage=dict(v=.0185,unit='USD per GB-month, first 10 GB free, no egress fee',src='https://developers.cloudflare.com/r2/pricing/'),
 usd_myr=dict(v=4.159,unit='RM per USD, ECB reference rate 2026-12-24',src='https://api.frankfurter.dev/v1/latest?base=USD&symbols=MYR'))
A=dict(share_choosing_weekly='of visitors who give, the share that picks a weekly bowl: 10 / 25 / 50%',pledge='RM per week: 5 / 10 / 20',animals_per_supporter='one animal per supporter, so one photo a week per supporter (most expensive case)',review_seconds='seconds for one person check: 40 / 20 / 15',wrong_share='wrong uploads 0.5 / 2 / 5%, nobody has measured it',photo='150 KB stored per photo, kept 12 months',retention='no lift from weekly photos is assumed',review_pay='reviewers are paid the legal minimum wage. The wage is checked, that reviewers get exactly this is assumed',upload='every carer uploads every week. Weeks without a photo or skip are not released, the money waits')
W=52/12
def keep(m):  # straight lines between the published points
    pts=[(0,1),(2,.90),(7,.81),(12,.71)]
    for (a,x),(b,y) in zip(pts,pts[1:]):
        if m<=b: return x+(y-x)*(m-a)/(b-a)
def cost(sup,wk,sec,q=.02):
    up=sup*W; rv=up*((1-q)*(1-tp)+q*(1-fp)+rec); gb=up*12*150/1e6; host=(S['workers_paid']['v']+max(0,gb-10)*S['r2_storage']['v'])*S['usd_myr']['v']
    gross=sup*wk*W; fee=sup*S['fpx_fee']['v']*W/4;   # one bank payment every four weeks
    h=rv*sec/3600
    return dict(supporters=round(sup,1),gross_rm=round(gross,2),fee_rm=round(fee,2),hosting_rm=round(host,2),inference_rm=0,photos=round(up),reviews=round(rv,1),review_hours=round(h,2),review_rm=round(h*S['min_wage_hour']['v'],2),held_rm=round(gross*rv/up,2),net_rm=round(gross-fee-host-h*S['min_wage_hour']['v'],2),wrong_released_rm=round(up*q*fp*wk,2),cost_share=round((fee+host+h*S['min_wage_hour']['v'])/gross,4))
vis={}; sup={}
for n,ch,wk,sec in [('low',.10,5,40),('mid',.25,10,20),('high',.50,20,15)]:
    new=1000*S['visitor_gives']['v']*ch; k=[keep(m) for m in range(12)]
    M12=[cost(new*sum(k[:m]),wk,sec) for m in range(1,13)]; vis[n]=dict(new_supporters_per_month=round(new,2),weekly_rm=wk,month_1=M12[0],month_6=M12[5],supporter_months=round(sum(new*sum(k[:m]) for m in range(1,13)),1),net_by_month=[x['net_rm'] for x in M12],month_12=M12[-1],year={q:round(sum(x[q] for x in M12),2) for q in('gross_rm','fee_rm','hosting_rm','review_hours','review_rm','held_rm','net_rm')},left_after_12_months=round(1-keep(12),3),visitors_for_1000_supporters=round(1e6/new)); sup[n]=dict(weekly_rm=wk,review_seconds=sec,**cost(1000,wk,sec))
fraud=[dict(wrong_share=q,**{k:cost(1000,10,20,q)[k] for k in('reviews','review_hours','wrong_released_rm','net_rm')}) for q in(.005,.02,.05)]
tph=M['operating']['by_scene']['most different scene']['true_pass']; rv=1000*(.98*(1-tph)+.02*(1-fp)+rec); stress=dict(note='every weekly photo is as hard as the hardest quarter of the test',reviews_per_1000_uploads=round(rv,1),review_hours_per_1000_supporters=round(rv/1000*1000*W*20/3600,2))
def ch(far):
    p=[x for x in M['policy'] if x['validation_false_pass']==far][0]; return dict(far=far,reviews=p['reviews_per_1000_uploads'],wrong=p['wrong_releases_per_1000_uploads'],review_rm=p['reviews_per_1000_uploads']*20/3600*S['min_wage_hour']['v'],wrong_rm=p['wrong_releases_per_1000_uploads']*10,honest_waiting=1-p['auto_released_honest'])
weekly_vs_four_weekly=dict(weekly_charge_fee_share=round(1.25/10,4),four_weekly_charge_fee_share=round(1.25/40,4))
o=dict(checked='2026-12-27',threshold_far=.05,true_pass=tp,false_pass=fp,recycled_false_alarm=rec,sources=S,assumptions=A,per_1000_monthly_visitors=vis,per_1000_supporters=sup,wrong_upload_share=fraud,stress=stress,threshold_choice=[ch(.02),ch(.05)],weekly_vs_four_weekly=weekly_vs_four_weekly)
json.dump(o,open(R+'results/economics.json','w'),indent=1); 
for a in vis: print(a,json.dumps(vis[a]))
for a in sup: print('S',a,json.dumps(sup[a]))
print(json.dumps(fraud)); print(json.dumps(o['threshold_choice']),weekly_vs_four_weekly)
