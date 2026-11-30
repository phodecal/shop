// Chỉ điền dữ liệu đã xác nhận. ID tương ứng products.js.
window.SHOWROOM_DATA={
  1:{images:[],vehicles:[],compatibility:'',warranty:'',video:''},
  2:{images:[],vehicles:[]},3:{images:[],vehicles:[]},4:{images:[],vehicles:[]},5:{images:[],vehicles:[]},6:{images:[],vehicles:[]}
};

for (const product of PRODUCTS) {
  if (product.customImage) {
    const details = window.SHOWROOM_DATA[product.id] ||= {};
    details.images = [product.image];
    details.illustrative = false;
  }
}
