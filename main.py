import tkinter as tk

# 创建小星的窗口
window = tk.Tk()
window.title("小星 X-01")
window.resizable(False, False)

# 画布宽 600 像素，高 360 像素
face = tk.Canvas(window, width=600, height=360, bg="#101D32", highlightthickness=0)
face.pack()

# 左眼。四个数字依次是外框的左、上、右、下边界
left_eye = face.create_oval(160, 170, 240, 190, fill="#70DFFF", outline="")

# 练习：在下面空行画右眼。把左眼向右平移 200 像素
face.create_oval(360, 120, 440, 240, fill="#70DFFF", outline="")
window.after(1000, face.coords, left_eye, 160, 120, 240, 240)
def blink():
    # 第一步：闭眼
    face.coords(left_eye, 160, 170, 240, 190)

    # 第二步：150毫秒后睁眼
    window.after(150, face.coords, left_eye, 160, 120, 240, 240)

    # 第三步：3秒后再次眨眼
    window.after(3000, blink)

# 启动第一次眨眼
window.after(3000, blink)
# 保持窗口打开。画眼睛的代码要写在这一行之前
window.mainloop()
