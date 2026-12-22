# -*- coding: utf-8 -*-
import sys, os
sys.path.insert(0, 'C:/Users/muthu/AppData/Roaming/Python/Python314/site-packages')
os.chdir(os.path.dirname(os.path.abspath(__file__)))
exec(compile(open('train_model.py', encoding='utf-8').read(), 'train_model.py', 'exec'))
