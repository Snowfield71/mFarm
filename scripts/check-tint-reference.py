"""Compare the new source-over pigment layers to the archived, baked variants."""
from pathlib import Path
from PIL import Image
import numpy as np
import json, re

root = Path(__file__).resolve().parents[1]
old = root / 'artifacts/tint-baseline'
ui = root / 'Server/assets/textures/ui/farm/workshops/animations'
ts = (root/'Web/assets/scripts/utils/ImageCache.ts').read_text(encoding='utf8')
player = (root/'Web/assets/scripts/ui/mainui/panels/WorkshopPlayer.ts').read_text(encoding='utf8')
def load(file):
    with Image.open(file) as img:
        return np.asarray(img.convert('RGBA'))
def comparison(base,mask,ref,rgb,size=None):
    rgb=np.array([rgb>>16,rgb>>8&255,rgb&255],dtype=np.float32)
    m=mask[:,:,3:]/255.
    a=base[:,:,3:]/255.*(1-m)
    premul=base[:,:,:3]*a+mask[:,:,:3]*m*rgb/255.
    delta=premul-ref[:,:,:3]*(ref[:,:,3:]/255.)
    alpha=255*(a+m)-ref[:,:,3:]
    if size:
        # Block-averaged error of the composed stamp at 336 x 602 room scale.
        for axis, length in enumerate(size):
            moved=np.moveaxis(np.concatenate((delta,alpha),axis=2),axis,0)
            averaged=np.stack([chunk.mean(axis=0) for chunk in np.array_split(moved,length)])
            combined=np.moveaxis(averaged,0,axis)
            delta,alpha=combined[:,:,:3],combined[:,:,3:]
    return max(abs(delta).max(),abs(delta-alpha).max()), abs(delta).mean(), abs(alpha).max()
def check():
    rects=json.loads(re.search(r'^  motion_6: (.*),$',ts,re.M)[1])
    atlas=load(ui/'motion_6.png')
    def cell(index):
        x,y,w,h,*_=rects[index]
        return atlas[y:y+h,x:x+w]
    # Validate the actual alpha on both sides of the outlet, including
    # the draining poses. A missing row would expose the brown trough.
    def coverage(k):
        a=cell(k)[:,:,3].astype(float)/255
        b=cell(k+1)[:,:,3].astype(float)/255
        return 1-(1-a)*(1-b)
    assert coverage(7)[10:23,58:124].min()>.98
    for key in [15,17,19,21]:
        assert coverage(key)[-12:,106:109].min()>.95,key
    assert coverage(23)[:,11:14].min()>.95
    for i,rgb in enumerate([0xf44152,0x8dc537,0xfbb02c]):
        assert hex(rgb) in player
        img=load(old/'grids'/f'juice_{i}.png')
        # Only compare the visible, unobstructed fruit. The new layer no
        # longer bakes the wooden press head over the centre of the juice.
        visible=load(root/'ArtSource/ui/workshops/grids/motion_6.png')[253:287,56:238,3]==0
        metrics=[comparison(cell(7)[visible,None],cell(8)[visible,None],
                            img[253:287,56:238][visible,None],rgb)]
        regions=[(23,15,139,384),(26,24,135,413)]
        regions.extend((9+j*2,n,44,310) for j,n in enumerate([4,6,8,11,16,19,21]))
        for key,n,x,y in regions:
            x+=296*n%img.shape[1]
            y+=296*n//img.shape[1]*440
            h,w=cell(key).shape[:2]
            metrics.append(comparison(cell(key),cell(key+1),img[y:y+h,x:x+w],rgb))
        worst=np.max(metrics,axis=0)
        print(hex(rgb),len(metrics),'max channel, mean, alpha',worst)
        assert worst[0]<3 and worst[2]<1
    def part(img,k):
        cols=img.shape[1]//320
        if cols==4: k=[8,9,10,11,12,13,22,23].index(k)
        x=k%cols*320+3
        y=k//cols*192+3
        return img[y:y+186,x:x+314]
    sheet=load(ui/'process_parts.png')
    ref=load(old/'runtime/process_parts.png')
    for k in [5,8,9,10,11,22,23]:
        assert np.array_equal(part(sheet,k),part(ref,k))
    for k in [12]:
        metrics=[comparison(part(sheet,k),part(sheet,k+1),part(ref,k+j),rgb)
                 for j,rgb in enumerate([0xf94926,0xffdf8a,0xffba22,0xe73465,0x9d1438])]
        print('sauce',k,np.max(metrics,axis=0))
        assert max(m[1] for m in metrics)<1
        size=(11,94) if k==12 else (57,49)
        scaled=[comparison(part(sheet,k),part(sheet,k+1),part(ref,k+j),rgb,size)
                for j,rgb in enumerate([0xf94926,0xffdf8a,0xffba22,0xe73465,0x9d1438])]
        print('display estimate',k,np.max(scaled,axis=0))
if __name__=='__main__':
    check()

