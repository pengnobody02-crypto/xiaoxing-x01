import tkinter as tk

window = tk.Tk()
window.title("小星 X-01 · 第 1 课参考")
window.resizable(False, False)

face = tk.Canvas(window, width=600, height=360, bg="#101D32", highlightthickness=0)
face.pack()

# 左眼中心在 (200, 180)，右眼中心在 (400, 180)
# 每只眼睛的外框宽 80 像素，高 120 像素
face.create_oval(160, 120, 240, 240, fill="#70DFFF", outline="")
face.create_oval(360, 120, 440, 240, fill="#70DFFF", outline="")

window.mainloop()
